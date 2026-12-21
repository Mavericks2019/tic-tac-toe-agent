export const BOARD_SIZE = 15;
export const WIN_LENGTH = 5;
export const BOARD_CELLS = BOARD_SIZE * BOARD_SIZE;

const DIRECTIONS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

export function createBoard() {
  return Array(BOARD_CELLS).fill("");
}

export function getAvailableMoves(board) {
  return board
    .map((cell, index) => (cell === "" ? index : -1))
    .filter((index) => index !== -1);
}

function inBounds(row, col) {
  return row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;
}

function getCell(board, row, col) {
  return inBounds(row, col) ? board[row * BOARD_SIZE + col] : "";
}

export function getWinner(board) {
  for (let index = 0; index < board.length; index += 1) {
    const symbol = board[index];
    if (symbol !== "X" && symbol !== "O") continue;

    const row = Math.floor(index / BOARD_SIZE);
    const col = index % BOARD_SIZE;
    for (const [rowStep, colStep] of DIRECTIONS) {
      const previous = getCell(board, row - rowStep, col - colStep);
      if (previous === symbol) continue;

      const line = [];
      for (let step = 0; step < WIN_LENGTH; step += 1) {
        const nextRow = row + rowStep * step;
        const nextCol = col + colStep * step;
        if (getCell(board, nextRow, nextCol) !== symbol) break;
        line.push(nextRow * BOARD_SIZE + nextCol);
      }
      if (line.length >= WIN_LENGTH) {
        return { symbol, line: line.slice(0, WIN_LENGTH) };
      }
    }
  }
  return null;
}

export function isDraw(board) {
  return !getWinner(board) && getAvailableMoves(board).length === 0;
}

export function getGameStatus(board) {
  const winner = getWinner(board);
  if (winner) return { finished: true, winner: winner.symbol, line: winner.line };
  if (isDraw(board)) return { finished: true, winner: null, line: [] };
  return { finished: false, winner: null, line: [] };
}

export function isLegalMove(board, index) {
  return Number.isInteger(index) && index >= 0 && index < BOARD_CELLS && board[index] === "";
}

export function applyMove(board, index, symbol) {
  if (!isLegalMove(board, index)) {
    throw new Error(`Illegal move at index ${index}`);
  }
  if (symbol !== "X" && symbol !== "O") {
    throw new Error(`Unknown symbol ${symbol}`);
  }
  const next = [...board];
  next[index] = symbol;
  return next;
}

export function indexFromMove(row, col) {
  if (!Number.isInteger(row) || !Number.isInteger(col)) return -1;
  if (!inBounds(row, col)) return -1;
  return row * BOARD_SIZE + col;
}

export function moveFromIndex(index) {
  return { row: Math.floor(index / BOARD_SIZE), col: index % BOARD_SIZE };
}
