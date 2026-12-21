import { applyMove, createBoard, getGameStatus, getAvailableMoves, moveFromIndex } from "./game.js";
import { createDeepSeekAgent } from "./agent.js";

const boardElement = document.querySelector("#board");
const statusElement = document.querySelector("#status");
const resetButton = document.querySelector("#reset");
const messageLogElement = document.querySelector("#message-log");

let board = createBoard();
let busy = false;
let agent = createDeepSeekAgent({
  endpoint: globalThis.GOMOKU_AGENT_ENDPOINT || "/api/agent/move",
});

function addLog(text) {
  const item = document.createElement("li");
  item.textContent = text;
  messageLogElement.prepend(item);
}

function render() {
  const game = getGameStatus(board);
  const winningCells = new Set(game.line);
  boardElement.replaceChildren();
  board.forEach((cell, index) => {
    const button = document.createElement("button");
    button.className = `cell${winningCells.has(index) ? " winning" : ""}`;
    button.textContent = cell;
    button.setAttribute("aria-label", `第 ${Math.floor(index / 15) + 1} 行第 ${(index % 15) + 1} 列 ${cell || "空"}`);
    button.disabled = busy || Boolean(cell) || game.finished;
    button.addEventListener("click", () => humanMove(index));
    boardElement.append(button);
  });

  if (game.finished) {
    statusElement.textContent = game.winner ? `${game.winner} 获胜` : "和棋";
  } else if (busy) {
    statusElement.textContent = "DeepSeek V4.1 Flash 正在思考…";
  } else {
    statusElement.textContent = "轮到你下棋，你是 X";
  }
}

async function humanMove(index) {
  if (busy || !isHumanTurn() || !getAvailableMoves(board).includes(index)) return;
  board = applyMove(board, index, "X");
  addLog(`你选择了 ${formatMove(index)}`);
  render();
  if (getGameStatus(board).finished) return;

  busy = true;
  render();
  try {
    const aiDecision = await agent.chooseMove(board);
    board = applyMove(board, aiDecision.index, "O");
    const reason = aiDecision.reason ? `（${aiDecision.reason}）` : "";
    addLog(`DeepSeek 选择了 ${formatMove(aiDecision.index)}${reason}`);
  } catch (error) {
    addLog(`DeepSeek 代理不可用：${error.message}`);
  } finally {
    busy = false;
    render();
  }
}

function isHumanTurn() {
  const xCount = board.filter((cell) => cell === "X").length;
  const oCount = board.filter((cell) => cell === "O").length;
  return xCount === oCount;
}

function formatMove(index) {
  const move = moveFromIndex(index);
  return `第 ${move.row + 1} 行第 ${move.col + 1} 列`;
}

function reset() {
  board = createBoard();
  busy = false;
  agent = createDeepSeekAgent({
    endpoint: globalThis.GOMOKU_AGENT_ENDPOINT || "/api/agent/move",
  });
  messageLogElement.replaceChildren();
  addLog("新五子棋游戏开始");
  render();
}

resetButton.addEventListener("click", reset);
addLog("新五子棋游戏开始");
render();
