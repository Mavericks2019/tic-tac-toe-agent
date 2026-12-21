const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function createBoard() {
  return Array(9).fill("");
}

export function getAvailableMoves(board) {
  return board
    .map((cell, index) => (cell === "" ? index : -1))
    .filter((index) => index !== -1);
}

export function getWinner(board) {
  for (const [a, b, c] of WIN_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { symbol: board[a], line: [a, b, c] };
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
  return Number.isInteger(index) && index >= 0 && index < 9 && board[index] === "";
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
  return row * 3 + col;
}

export function moveFromIndex(index) {
  return { row: Math.floor(index / 3), col: index % 3 };
}

export { WIN_LINES };
