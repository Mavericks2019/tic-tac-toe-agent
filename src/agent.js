import { indexFromMove, isLegalMove, moveFromIndex } from "./game.js";

export const CHOOSE_MOVE_TOOL = {
  type: "function",
  function: {
    name: "choose_move",
    description: "Choose one legal square for the tic-tac-toe move.",
    parameters: {
      type: "object",
      properties: {
        row: { type: "integer", minimum: 0, maximum: 2 },
        col: { type: "integer", minimum: 0, maximum: 2 },
      },
      required: ["row", "col"],
      additionalProperties: false,
    },
  },
};

export function createSystemMessage(symbol = "O") {
  return {
    role: "system",
    content: [
      "You are a tic-tac-toe agent.",
      `You play as ${symbol}.`,
      "Return exactly one choose_move tool call.",
      "The row and col values are zero-based integers from 0 to 2.",
      "Choose an empty square from the board.",
    ].join(" "),
  };
}

export function boardToText(board) {
  return board.map((cell) => cell || ".").join(" | ");
}

function parseAction(assistantMessage) {
  const call = assistantMessage?.tool_calls?.find(
    (candidate) => candidate?.function?.name === "choose_move",
  );
  if (!call) {
    return { ok: false, error: "The assistant did not return a choose_move tool call." };
  }

  try {
    const args = JSON.parse(call.function.arguments);
    const index = indexFromMove(args.row, args.col);
    return { ok: true, call, args, index };
  } catch (error) {
    return { ok: false, error: `Invalid JSON arguments: ${error.message}`, call };
  }
}

export function createDeepSeekAgent({ endpoint = "/api/chat", symbol = "O" } = {}) {
  const agent = {
    endpoint,
    symbol,
    messages: [createSystemMessage(symbol)],
    reset() {
      this.messages = [createSystemMessage(this.symbol)];
    },
    async chooseMove(board) {
      const userMessage = {
        role: "user",
        content: [
          `Choose a move for ${this.symbol}.`,
          `Board indexes are 0 to 8, left to right and top to bottom.`,
          `Current board: ${boardToText(board)}`,
          `Board JSON: ${JSON.stringify(board)}`,
        ].join("\n"),
      };
      this.messages.push(userMessage);

      for (let attempt = 1; attempt <= 3; attempt += 1) {
        const response = await fetch(this.endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: this.messages, tools: [CHOOSE_MOVE_TOOL] }),
        });
        const payload = await response.json();
        if (!response.ok) {
          throw new Error(payload.error || `Agent request failed with ${response.status}`);
        }

        const assistantMessage = payload.message;
        this.messages.push(assistantMessage);
        const action = parseAction(assistantMessage);
        const index = action.index;
        const valid = action.ok && isLegalMove(board, index);
        const result = valid
          ? { ok: true, message: `Move ${moveFromIndex(index).row},${moveFromIndex(index).col} is legal.` }
          : {
              ok: false,
              error: action.error || `Square ${index} is occupied or invalid.`,
              retry: attempt < 3,
            };

        const toolCallId = action.call?.id || `local-validation-${attempt}`;
        this.messages.push({
          role: "tool",
          tool_call_id: toolCallId,
          content: JSON.stringify(result),
        });

        if (valid) return index;
      }

      throw new Error("DeepSeek did not produce a legal move after three attempts.");
    },
  };
  return agent;
}
