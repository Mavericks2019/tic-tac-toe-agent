import test from "node:test";
import assert from "node:assert/strict";
import {
  BOARD_CELLS,
  applyMove,
  createBoard,
  getGameStatus,
  getWinner,
  isLegalMove,
  moveFromIndex,
} from "../src/game.js";
import { createSystemMessage } from "../src/agent.js";

test("an empty Gomoku board has 225 legal moves", () => {
  const board = createBoard();
  assert.equal(board.length, BOARD_CELLS);
  assert.equal(board.every((cell) => cell === ""), true);
});

test("game logic detects five horizontal stones", () => {
  let board = createBoard();
  for (let col = 3; col < 8; col += 1) {
    board = applyMove(board, 7 * 15 + col, "X");
  }
  assert.deepEqual(getWinner(board), {
    symbol: "X",
    line: [108, 109, 110, 111, 112],
  });
  assert.equal(getGameStatus(board).finished, true);
});

test("game logic detects five diagonal stones", () => {
  let board = createBoard();
  for (let offset = 0; offset < 5; offset += 1) {
    board = applyMove(board, (2 + offset) * 15 + 4 + offset, "O");
  }
  assert.equal(getWinner(board).symbol, "O");
  assert.equal(getGameStatus(board).finished, true);
});

test("occupied squares are illegal", () => {
  const board = applyMove(createBoard(), 112, "O");
  assert.equal(isLegalMove(board, 112), false);
  assert.throws(() => applyMove(board, 112, "X"), /Illegal move/);
});

test("move indexes map to zero-based rows and columns", () => {
  assert.deepEqual(moveFromIndex(5 * 15 + 7), { row: 5, col: 7 });
});

test("browser agent asks for strict JSON coordinates", () => {
  const prompt = createSystemMessage("O").content;
  assert.match(prompt, /JSON/);
  assert.match(prompt, /0 to 14/);
});
