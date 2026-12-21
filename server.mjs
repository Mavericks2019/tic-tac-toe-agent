import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  BOARD_CELLS,
  BOARD_SIZE,
  getAvailableMoves,
  getGameStatus,
} from "./src/game.js";
import { DeepSeekAgent } from "./server/deepseek-agent.mjs";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_MODEL = "deepseek-v4-pro";
const DEFAULT_THINKING = "disabled";
const DEFAULT_REASONING_EFFORT = "none";
const PUBLIC_FILES = new Set([
  "/",
  "/index.html",
  "/styles.css",
  "/src/app.js",
  "/src/agent.js",
  "/src/game.js",
]);

function loadDotEnv() {
  const envPath = path.join(ROOT, ".env");
  return readFile(envPath, "utf8")
    .then((text) => {
      for (const rawLine of text.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith("#")) continue;
        const separator = line.indexOf("=");
        if (separator < 0) continue;
        const key = line.slice(0, separator).trim();
        const value = line.slice(separator + 1).trim().replace(/^['"]|['"]$/g, "");
        if (key && process.env[key] === undefined) process.env[key] = value;
      }
    })
    .catch((error) => {
      if (error.code !== "ENOENT") throw error;
    });
}

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

function sendJson(res, statusCode, data) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.setEncoding("utf8");
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 2_000_000) {
        reject(new Error("Request body is too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(body || "{}"));
      } catch {
        reject(new Error("Request body must be valid JSON"));
      }
    });
    req.on("error", reject);
  });
}

function sanitizeMessages(messages) {
  if (!Array.isArray(messages) || messages.length === 0) {
    throw new Error("messages must be a non-empty array");
  }
  return messages.map((message) => {
    if (!message || typeof message !== "object") throw new Error("Invalid message");
    if (!["system", "user", "assistant"].includes(message.role)) {
      throw new Error(`Unsupported message role: ${message.role}`);
    }
    if (typeof message.content !== "string") {
      throw new Error("Each message must contain string content");
    }
    return { role: message.role, content: message.content };
  });
}

function validateBoard(board) {
  if (!Array.isArray(board) || board.length !== BOARD_CELLS) {
    throw new Error(`board must contain ${BOARD_CELLS} cells`);
  }
  if (board.some((cell) => !["", "X", "O"].includes(cell))) {
    throw new Error("board contains an invalid cell");
  }
}

function createConfiguredAgent() {
  const thinking = process.env.DEEPSEEK_THINKING || DEFAULT_THINKING;
  const reasoningEffort = process.env.DEEPSEEK_REASONING_EFFORT || DEFAULT_REASONING_EFFORT;
  return new DeepSeekAgent({
    name: "DeepSeek",
    symbol: "O",
    model: process.env.DEEPSEEK_MODEL || DEFAULT_MODEL,
    apiKey: process.env.DEEPSEEK_API_KEY,
    thinking,
    reasoningEffort,
    maxTokens: Number(
      process.env.DEEPSEEK_MAX_TOKENS || (thinking === "enabled" ? 120000 : 1200),
    ),
    timeoutMs: Number(process.env.DEEPSEEK_TIMEOUT_MS || 180000),
  });
}

async function runAgentMove(body) {
  const board = body.board;
  validateBoard(board);
  const status = getGameStatus(board);
  if (status.finished) throw new Error("The game is already finished");
  if (getAvailableMoves(board).length === 0) throw new Error("There are no legal moves");

  const agent = createConfiguredAgent();
  agent.messages = sanitizeMessages(body.messages);
  const result = await agent.chooseMove(board, { appendUser: false });
  return {
    move: result.move,
    model: result.model,
    messages: result.messages,
    trace: result.trace,
  };
}

async function serveStatic(req, res, pathname) {
  if (!PUBLIC_FILES.has(pathname)) {
    sendJson(res, 404, { error: "Not found" });
    return;
  }
  const requested = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.resolve(ROOT, `.${requested}`);
  try {
    const fileStat = await stat(filePath);
    if (!fileStat.isFile()) throw new Error("Not a file");
    const extension = path.extname(filePath).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME_TYPES[extension] || "application/octet-stream" });
    createReadStream(filePath).pipe(res);
  } catch {
    sendJson(res, 404, { error: "Not found" });
  }
}

await loadDotEnv();
const port = Number(process.env.PORT || 3000);
const server = http.createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", process.env.ALLOWED_ORIGIN || "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  if (url.pathname === "/api/agent/move" && req.method === "POST") {
    try {
      sendJson(res, 200, await runAgentMove(await readJson(req)));
    } catch (error) {
      sendJson(res, 500, { error: error.message });
    }
    return;
  }

  if (url.pathname === "/api/health" && req.method === "GET") {
    sendJson(res, 200, {
      ok: true,
      hasKey: Boolean(process.env.DEEPSEEK_API_KEY),
      model: process.env.DEEPSEEK_MODEL || DEFAULT_MODEL,
      thinking: process.env.DEEPSEEK_THINKING || DEFAULT_THINKING,
      reasoningEffort: process.env.DEEPSEEK_REASONING_EFFORT || DEFAULT_REASONING_EFFORT,
      boardSize: BOARD_SIZE,
    });
    return;
  }

  if (req.method === "GET") {
    await serveStatic(req, res, decodeURIComponent(url.pathname));
    return;
  }

  sendJson(res, 405, { error: "Method not allowed" });
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Gomoku Agent running at http://localhost:${port}`);
  console.log(`DeepSeek model: ${process.env.DEEPSEEK_MODEL || DEFAULT_MODEL}`);
  console.log(`Thinking mode: ${process.env.DEEPSEEK_THINKING || DEFAULT_THINKING}`);
  console.log(`Reasoning effort: ${process.env.DEEPSEEK_REASONING_EFFORT || DEFAULT_REASONING_EFFORT}`);
});
