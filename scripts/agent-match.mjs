import { readFile, writeFile } from "node:fs/promises";
import {
  applyMove,
  createBoard,
  getAvailableMoves,
  getGameStatus,
} from "../src/game.js";
import { DeepSeekAgent } from "../server/deepseek-agent.mjs";

const ROOT = new URL("..", import.meta.url);
const DEFAULT_MODEL = "deepseek-v4-pro";
const DEFAULT_THINKING = "disabled";
const DEFAULT_REASONING_EFFORT = "none";

async function loadDotEnv() {
  const envPath = new URL(".env", ROOT);
  try {
    const text = await readFile(envPath, "utf8");
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const separator = line.indexOf("=");
      if (separator < 0) continue;
      const key = line.slice(0, separator).trim();
      const value = line.slice(separator + 1).trim().replace(/^['"]|['"]$/g, "");
      if (key && process.env[key] === undefined) process.env[key] = value;
    }
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

function readOption(name, fallback) {
  const prefix = `${name}=`;
  const item = process.argv.slice(2).find((argument) => argument.startsWith(prefix));
  return item ? item.slice(prefix.length) : fallback;
}

function createPlayer(name, model, symbol, apiKey) {
  const thinking = process.env[`${name.toUpperCase()}_THINKING`] || process.env.DEEPSEEK_THINKING || DEFAULT_THINKING;
  const reasoningEffort = process.env[`${name.toUpperCase()}_REASONING_EFFORT`]
    || process.env.DEEPSEEK_REASONING_EFFORT
    || DEFAULT_REASONING_EFFORT;
  return new DeepSeekAgent({
    name,
    symbol,
    model,
    apiKey,
    thinking,
    reasoningEffort,
    maxTokens: Number(
      process.env[`${name.toUpperCase()}_MAX_TOKENS`]
        || process.env.DEEPSEEK_MAX_TOKENS
        || (thinking === "enabled" ? 120000 : 1200),
    ),
    timeoutMs: Number(process.env.DEEPSEEK_TIMEOUT_MS || 180000),
  });
}

function formatResult(result, proSymbol, flashSymbol) {
  if (result.winner === proSymbol) return "Pro 胜";
  if (result.winner === flashSymbol) return "Flash 胜";
  return "和棋";
}

async function playGame(gameNumber, { apiKey, proModel, flashModel, maxMoves }) {
  const proSymbol = gameNumber % 2 === 1 ? "X" : "O";
  const flashSymbol = proSymbol === "X" ? "O" : "X";
  const pro = createPlayer("Pro", proModel, proSymbol, apiKey);
  const flash = createPlayer("Flash", flashModel, flashSymbol, apiKey);
  const players = [pro, flash];
  let board = createBoard();
  let moveCount = 0;
  let retries = 0;
  const log = [];

  while (!getGameStatus(board).finished && moveCount < maxMoves) {
    const player = players[moveCount % 2];
    const decision = await player.chooseMove(board, {
      context: `Game ${gameNumber}, move ${moveCount + 1}. The other agent will move after you.`,
    });
    retries += Math.max(0, decision.trace.attempts.length - 1);
    board = applyMove(board, decision.index, player.symbol);
    moveCount += 1;
    const move = decision.move;
    log.push(
      `  ${player.name}(${player.symbol}) -> (${move.row},${move.col})${move.reason ? ` ${move.reason}` : ""}`,
    );
  }

  const status = getGameStatus(board);
  const result = status.finished ? status : { finished: true, winner: null, line: [] };
  if (!status.finished && moveCount >= maxMoves) {
    log.push(`  达到 maxMoves=${maxMoves}，本局按和棋统计`);
  }
  return {
    game: gameNumber,
    winner: result.winner,
    result: formatResult(result, proSymbol, flashSymbol),
    proSymbol,
    flashSymbol,
    moves: moveCount,
    retries,
    log,
  };
}

await loadDotEnv();
const apiKey = process.env.DEEPSEEK_API_KEY;
if (!apiKey || apiKey === "replace-with-your-key") {
  throw new Error("DEEPSEEK_API_KEY is missing in .env");
}

const games = Number(readOption("--games", "10"));
const maxMoves = Number(readOption("--max-moves", "225"));
const proModel = readOption("--pro-model", "deepseek-v4-pro");
const flashModel = readOption("--flash-model", "deepseek-flash");
const selectedGames = readOption("--game-numbers", "")
  .split(",")
  .map((value) => Number(value.trim()))
  .filter((value) => Number.isInteger(value) && value > 0);
const gameNumbers = selectedGames.length > 0
  ? selectedGames
  : Array.from({ length: games }, (_, index) => index + 1);
if (!Number.isInteger(games) || games < 1) throw new Error("--games must be a positive integer");
if (!Number.isInteger(maxMoves) || maxMoves < 1 || maxMoves > 225) {
  throw new Error("--max-moves must be between 1 and 225");
}

console.log(`开始 ${gameNumbers.length} 局五子棋对局`);
console.log(`Pro 模型: ${proModel}`);
console.log(`Flash 模型: ${flashModel}`);
console.log(`Pro thinking: ${process.env.PRO_THINKING || process.env.DEEPSEEK_THINKING || DEFAULT_THINKING}`);
console.log(`Flash thinking: ${process.env.FLASH_THINKING || process.env.DEEPSEEK_THINKING || DEFAULT_THINKING}`);
console.log("");

const results = await Promise.all(gameNumbers.map((game) => (async () => {
  console.log(`第 ${game} 局已启动，先手: ${game % 2 === 1 ? "Pro" : "Flash"}`);
  try {
    const result = await playGame(game, { apiKey, proModel, flashModel, maxMoves });
    console.log(`第 ${game} 局完成，结果: ${result.result}，${result.moves} 手，格式重试 ${result.retries} 次`);
    console.log(result.log.join("\n"));
    return result;
  } catch (error) {
    const failed = { game, result: "运行失败", error: error.message, moves: 0, retries: 0, log: [] };
    console.error(`第 ${game} 局失败: ${error.message}`);
    return failed;
  }
})()));
results.sort((left, right) => left.game - right.game);

const summary = results.reduce(
  (stats, result) => {
    stats.games += 1;
    if (result.result === "运行失败") {
      stats.failures += 1;
      return stats;
    }
    stats.moves += result.moves || 0;
    stats.retries += result.retries || 0;
    if (result.result === "Pro 胜") stats.proWins += 1;
    else if (result.result === "Flash 胜") stats.flashWins += 1;
    else stats.draws += 1;
    return stats;
  },
  { games: 0, proWins: 0, flashWins: 0, draws: 0, failures: 0, moves: 0, retries: 0 },
);

console.log("========== 总结果 ==========");
console.log(`总局数: ${summary.games}`);
console.log(`Pro 胜: ${summary.proWins}`);
console.log(`Flash 胜: ${summary.flashWins}`);
console.log(`和棋: ${summary.draws}`);
console.log(`总落子数: ${summary.moves}`);
console.log(`JSON/非法坐标重试: ${summary.retries}`);
console.log("");
const report = {
  generatedAt: new Date().toISOString(),
  config: {
    proModel,
    flashModel,
    proThinking: process.env.PRO_THINKING || process.env.DEEPSEEK_THINKING || DEFAULT_THINKING,
    flashThinking: process.env.FLASH_THINKING || process.env.DEEPSEEK_THINKING || DEFAULT_THINKING,
    reasoningEffort: process.env.DEEPSEEK_REASONING_EFFORT || DEFAULT_REASONING_EFFORT,
    maxTokens: Number(process.env.DEEPSEEK_MAX_TOKENS || 120000),
  },
  summary,
  games: results,
};
await writeFile(new URL("../match-results.json", import.meta.url), `${JSON.stringify(report, null, 2)}\n`);
console.log(`详细结果已保存到 ${new URL("../match-results.json", import.meta.url).pathname}`);
console.log(JSON.stringify(report, null, 2));
