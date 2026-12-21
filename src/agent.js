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

function parseChooseMove(assistantMessage) {
  const call = assistantMessage?.tool_calls?.find(
    (candidate) => candidate?.function?.name === "choose_move",
  );
  if (!call) return { ok: false, error: "The assistant did not return a choose_move tool call." };

  try {
    const args = JSON.parse(call.function.arguments || "{}");
    return {
      ok: true,
      call,
      index: indexFromMove(args.row, args.col),
    };
  } catch (error) {
    return { ok: false, call, error: `Invalid JSON arguments: ${error.message}` };
  }
}

async function requestModel(endpoint, messages) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      messages,
      tools: [CHOOSE_MOVE_TOOL],
      tool_choice: { type: "function", function: { name: "choose_move" } },
    }),
  });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error || `Agent request failed with ${response.status}`);
  }
  return payload.message;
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
      this.messages.push({
        role: "user",
        content: [
          `Choose a move for ${this.symbol}.`,
          "Return one choose_move tool call.",
          "Board indexes are 0 to 8, left to right and top to bottom.",
          `Current board: ${boardToText(board)}`,
          `Board JSON: ${JSON.stringify(board)}`,
        ].join("\n"),
      });

      for (let attempt = 1; attempt <= 3; attempt += 1) {
        const assistantMessage = await requestModel(this.endpoint, this.messages);
        this.messages.push(assistantMessage);
        const action = parseChooseMove(assistantMessage);
        const valid = action.ok && isLegalMove(board, action.index);
        const result = valid
          ? {
              ok: true,
              message: `Move ${moveFromIndex(action.index).row},${moveFromIndex(action.index).col} is legal.`,
            }
          : {
              ok: false,
              error: action.error || "The move is missing, occupied, or invalid.",
              retry: attempt < 3,
            };

        this.messages.push({
          role: "tool",
          tool_call_id: action.call?.id || `local-validation-${attempt}`,
          content: JSON.stringify(result),
        });

        if (valid) return action.index;
      }

      throw new Error("DeepSeek did not produce a legal move after three attempts.");
    },
  };
  return agent;
}
