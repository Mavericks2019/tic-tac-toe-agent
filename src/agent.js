import { BOARD_SIZE, indexFromMove } from "./game.js";

export function createSystemMessage(symbol = "O") {
  return {
    role: "system",
    content: [
      "You are a strong Gomoku agent.",
      `You play as ${symbol} on a ${BOARD_SIZE}x${BOARD_SIZE} board.`,
      "Five consecutive stones in any horizontal, vertical, or diagonal direction win.",
      "Analyze immediate wins, blocks, open fours, open threes, forks, and the opponent's threats.",
      "Reply with exactly one JSON object and no Markdown.",
      'The JSON shape is {"row": number, "col": number, "reason": "short explanation"}.',
      "Rows and columns are zero-based integers from 0 to 14.",
      "Choose an empty square from the current board.",
    ].join(" "),
  };
}

export function boardToText(board) {
  const rows = [];
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    const cells = board
      .slice(row * BOARD_SIZE, (row + 1) * BOARD_SIZE)
      .map((cell) => cell || ".")
      .join(" ");
    rows.push(`${String(row).padStart(2, "0")} ${cells}`);
  }
  return rows.join("\n");
}

export function createDeepSeekAgent({ endpoint = "/api/agent/move", symbol = "O" } = {}) {
  return {
    endpoint,
    symbol,
    messages: [createSystemMessage(symbol)],
    reset() {
      this.messages = [createSystemMessage(this.symbol)];
    },
    async chooseMove(board) {
      this.messages.push({
        role: "user",
        content: [
          `Choose a move for ${this.symbol}.`,
          "Return JSON only.",
          "The board uses X for the human, O for you, and . for an empty cell.",
          "The first number on each row is the zero-based row index.",
          `Current board:\n${boardToText(board)}`,
          `Board JSON: ${JSON.stringify(board)}`,
        ].join("\n"),
      });

      const response = await fetch(this.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          board,
          messages: this.messages,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || `Agent request failed with ${response.status}`);
      }

      this.messages = payload.messages || this.messages;
      const index = indexFromMove(payload.move.row, payload.move.col);
      return {
        index,
        reason: payload.move.reason || "",
        model: payload.model || "",
      };
    },
  };
}
