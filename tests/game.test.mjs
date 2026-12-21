import test from "node:test";
import assert from "node:assert/strict";
import {
  applyMove,
  createBoard,
  getGameStatus,
  getWinner,
  isLegalMove,
  moveFromIndex,
} from "../src/game.js";
import { CHOOSE_MOVE_TOOL, GET_BEST_MOVE_TOOL, createSystemMessage } from "../src/agent.js";

test("an empty board has nine legal moves", () => {
  const board = createBoard();
  assert.equal(board.length, 9);
  assert.equal(board.every((cell) => cell === ""), true);
});

test("game logic detects a row winner", () => {
  let board = createBoard();
  board = applyMove(board, 0, "X");
  board = applyMove(board, 1, "X");
  board = applyMove(board, 2, "X");
  assert.deepEqual(getWinner(board), { symbol: "X", line: [0, 1, 2] });
  assert.equal(getGameStatus(board).finished, true);
});

test("occupied squares are illegal", () => {
  const board = applyMove(createBoard(), 4, "O");
  assert.equal(isLegalMove(board, 4), false);
  assert.throws(() => applyMove(board, 4, "X"), /Illegal move/);
});

test("move indexes map to zero-based rows and columns", () => {
  assert.deepEqual(moveFromIndex(5), { row: 1, col: 2 });
});

test("agent exposes the local algorithm and final move tools", () => {
  assert.equal(GET_BEST_MOVE_TOOL.function.name, "get_best_move");
  assert.equal(CHOOSE_MOVE_TOOL.function.name, "choose_move");
  assert.deepEqual(CHOOSE_MOVE_TOOL.function.parameters.required, ["row", "col"]);
  assert.match(createSystemMessage("O").content, /get_best_move/);
});
