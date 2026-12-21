import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const ALLOWED_TOOL_NAMES = new Set(["get_best_move", "choose_move"]);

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
  ".svg": "image/svg+xml",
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
      if (body.length > 1_000_000) {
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
    const allowed = {};
    for (const key of ["role", "content", "tool_calls", "tool_call_id", "name", "reasoning_content"]) {
      if (message[key] !== undefined) allowed[key] = message[key];
    }
    if (!["system", "user", "assistant", "tool"].includes(allowed.role)) {
      throw new Error(`Unsupported message role: ${allowed.role}`);
    }
    return allowed;
  });
}

function sanitizeToolChoice(toolChoice) {
  const fallback = { type: "function", function: { name: "choose_move" } };
  if (!toolChoice || toolChoice.type !== "function") return fallback;
  const name = toolChoice.function?.name;
  if (!ALLOWED_TOOL_NAMES.has(name)) throw new Error(`Unsupported tool choice: ${name}`);
  return { type: "function", function: { name } };
}

async function callDeepSeek(body) {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey || apiKey === "replace-with-your-key") {
    throw new Error("DEEPSEEK_API_KEY is missing in the local server environment");
  }

  const requestBody = {
    model: process.env.DEEPSEEK_MODEL || "deepseek-chat",
    messages: sanitizeMessages(body.messages),
    tools: Array.isArray(body.tools) ? body.tools : [],
    tool_choice: sanitizeToolChoice(body.tool_choice),
    temperature: 0.2,
    thinking: { type: "disabled" },
  };

  const response = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(requestBody),
  });
  const data = await response.json();
  if (!response.ok) {
    const message = data?.error?.message || `DeepSeek returned HTTP ${response.status}`;
    throw new Error(message);
  }
  return data;
}

async function serveStatic(req, res, pathname) {
  const requested = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.resolve(ROOT, `.${requested}`);
  if (!filePath.startsWith(ROOT + path.sep)) {
    sendJson(res, 403, { error: "Forbidden" });
    return;
  }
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
  const origin = process.env.ALLOWED_ORIGIN || "*";
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");

  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  if (url.pathname === "/api/chat" && req.method === "POST") {
    try {
      const body = await readJson(req);
      const data = await callDeepSeek(body);
      sendJson(res, 200, {
        message: data.choices?.[0]?.message,
        usage: data.usage,
      });
    } catch (error) {
      sendJson(res, 500, { error: error.message });
    }
    return;
  }

  if (url.pathname === "/api/health" && req.method === "GET") {
    sendJson(res, 200, { ok: true, hasKey: Boolean(process.env.DEEPSEEK_API_KEY) });
    return;
  }

  if (req.method === "GET") {
    await serveStatic(req, res, decodeURIComponent(url.pathname));
    return;
  }

  sendJson(res, 405, { error: "Method not allowed" });
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Tic-Tac-Toe Agent running at http://localhost:${port}`);
});
