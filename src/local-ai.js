import { applyMove, getAvailableMoves, getGameStatus } from "./game.js";

function scoreTerminal(board, aiSymbol, humanSymbol, depth) {
  const status = getGameStatus(board);
  if (!status.finished) return null;
  if (status.winner === aiSymbol) return 10 - depth;
  if (status.winner === humanSymbol) return depth - 10;
  return 0;
}

function minimax(board, aiSymbol, humanSymbol, maximizing, depth) {
  const terminalScore = scoreTerminal(board, aiSymbol, humanSymbol, depth);
  if (terminalScore !== null) return terminalScore;

  const moves = getAvailableMoves(board);
  if (maximizing) {
    let best = -Infinity;
    for (const move of moves) {
      best = Math.max(
        best,
        minimax(applyMove(board, move, aiSymbol), aiSymbol, humanSymbol, false, depth + 1),
      );
    }
    return best;
  }

  let best = Infinity;
  for (const move of moves) {
    best = Math.min(
      best,
      minimax(applyMove(board, move, humanSymbol), aiSymbol, humanSymbol, true, depth + 1),
    );
  }
  return best;
}

export function chooseBestMove(board, aiSymbol = "O", humanSymbol = "X") {
  const moves = getAvailableMoves(board);
  if (moves.length === 0) return -1;

  let bestMove = moves[0];
  let bestScore = -Infinity;
  for (const move of moves) {
    const score = minimax(
      applyMove(board, move, aiSymbol),
      aiSymbol,
      humanSymbol,
      false,
      0,
    );
    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }
  }
  return bestMove;
}
