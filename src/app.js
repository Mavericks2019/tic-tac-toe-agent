import { applyMove, createBoard, getGameStatus, getAvailableMoves, moveFromIndex } from "./game.js";
import { chooseBestMove } from "./local-ai.js";
import { createDeepSeekAgent } from "./agent.js";

const boardElement = document.querySelector("#board");
const statusElement = document.querySelector("#status");
const modeElement = document.querySelector("#mode");
const resetButton = document.querySelector("#reset");
const messageLogElement = document.querySelector("#message-log");

let board = createBoard();
let busy = false;
let agent = createDeepSeekAgent({
  endpoint: globalThis.TICTACTOE_AGENT_ENDPOINT || "/api/chat",
});

function addLog(text) {
  const item = document.createElement("li");
  item.textContent = text;
  messageLogElement.prepend(item);
}

function render() {
  boardElement.replaceChildren();
  board.forEach((cell, index) => {
    const button = document.createElement("button");
    button.className = "cell";
    button.textContent = cell;
    button.setAttribute("aria-label", `格子 ${index + 1} ${cell || "空"}`);
    button.disabled = busy || Boolean(cell) || getGameStatus(board).finished;
    button.addEventListener("click", () => humanMove(index));
    boardElement.append(button);
  });

  const game = getGameStatus(board);
  if (game.finished) {
    statusElement.textContent = game.winner ? `${game.winner} 获胜` : "平局";
  } else if (busy) {
    statusElement.textContent = modeElement.value === "deepseek" ? "DeepSeek 正在思考…" : "本地 AI 正在思考…";
  } else {
    statusElement.textContent = "轮到你下棋，你是 X";
  }
}

function finishIfNeeded() {
  const game = getGameStatus(board);
  if (!game.finished) return false;
  render();
  return true;
}

async function humanMove(index) {
  if (busy || !isHumanTurn() || !getAvailableMoves(board).includes(index)) return;
  board = applyMove(board, index, "X");
  addLog(`你选择了 ${formatMove(index)}`);
  render();
  if (finishIfNeeded()) return;

  busy = true;
  render();
  try {
    const aiMove = modeElement.value === "deepseek"
      ? await agent.chooseMove(board)
      : chooseBestMove(board);
    board = applyMove(board, aiMove, "O");
    addLog(`AI 选择了 ${formatMove(aiMove)}`);
  } catch (error) {
    addLog(`DeepSeek 代理不可用，改用本地 Minimax：${error.message}`);
    try {
      const fallbackMove = chooseBestMove(board);
      board = applyMove(board, fallbackMove, "O");
      addLog(`本地 Minimax 选择了 ${formatMove(fallbackMove)}`);
    } catch (fallbackError) {
      addLog(`本地 Minimax 也失败了：${fallbackError.message}`);
    }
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
    endpoint: globalThis.TICTACTOE_AGENT_ENDPOINT || "/api/chat",
  });
  messageLogElement.replaceChildren();
  addLog("新游戏开始");
  render();
}

modeElement.addEventListener("change", () => {
  agent.reset();
  render();
});
resetButton.addEventListener("click", reset);
addLog("新游戏开始");
render();
