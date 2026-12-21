import { chooseBestMove } from "./local-ai.js";
import { indexFromMove, isLegalMove, moveFromIndex } from "./game.js";

export const GET_BEST_MOVE_TOOL = {
  type: "function",
  function: {
    name: "get_best_move",
    description: "Run the local minimax algorithm on the current board and return its recommended move. Call this before choose_move.",
    parameters: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
};

export const CHOOSE_MOVE_TOOL = {
  type: "function",
  function: {
    name: "choose_move",
    description: "Choose one legal square for the tic-tac-toe move, using the get_best_move result.",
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

const AGENT_TOOLS = [GET_BEST_MOVE_TOOL, CHOOSE_MOVE_TOOL];

export function createSystemMessage(symbol = "O") {
  return {
    role: "system",
    content: [
      "You are a tic-tac-toe agent.",
      `You play as ${symbol}.`,
      "First call get_best_move to consult the local minimax tool.",
      "After receiving its tool result, call choose_move exactly once.",
      "Use the recommended move unless you have a clear legal reason to choose another move.",
      "The row and col values are zero-based integers from 0 to 2.",
    ].join(" "),
  };
}

export function boardToText(board) {
  return board.map((cell) => cell || ".").join(" | ");
}

function parseToolCall(assistantMessage, toolName) {
  const call = assistantMessage?.tool_calls?.find(
    (candidate) => candidate?.function?.name === toolName,
  );
  if (!call) return null;
  let args = {};
  try {
    args = JSON.parse(call.function.arguments || "{}");
  } catch {
    return { call, args: null, error: "Tool arguments are not valid JSON." };
  }
  return { call, args };
}

async function requestModel(endpoint, messages, toolChoice) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      messages,
      tools: AGENT_TOOLS,
      tool_choice: toolChoice,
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
      const userMessage = {
        role: "user",
        content: [
          `Choose a move for ${this.symbol}.`,
          "First ask the local minimax tool for its recommendation.",
          "Then use the tool result to call choose_move.",
          "Board indexes are 0 to 8, left to right and top to bottom.",
          `Current board: ${boardToText(board)}`,
          `Board JSON: ${JSON.stringify(board)}`,
        ].join("\n"),
      };
      this.messages.push(userMessage);

      const analysisMessage = await requestModel(
        this.endpoint,
        this.messages,
        { type: "function", function: { name: "get_best_move" } },
      );
      this.messages.push(analysisMessage);

      const analysisCall = parseToolCall(analysisMessage, "get_best_move");
      if (!analysisCall?.call) {
        throw new Error("DeepSeek did not call get_best_move first.");
      }

      const bestIndex = chooseBestMove(board, this.symbol, this.symbol === "O" ? "X" : "O");
      const bestMove = moveFromIndex(bestIndex);
      this.messages.push({
        role: "tool",
        tool_call_id: analysisCall.call.id,
        content: JSON.stringify({
          ok: true,
          algorithm: "minimax",
          recommended_move: {
            index: bestIndex,
            row: bestMove.row,
            col: bestMove.col,
          },
          message: "This recommendation was calculated locally. Use it as the default move.",
        }),
      });

      for (let attempt = 1; attempt <= 3; attempt += 1) {
        const assistantMessage = await requestModel(
          this.endpoint,
          this.messages,
          { type: "function", function: { name: "choose_move" } },
        );
        this.messages.push(assistantMessage);
        const action = parseToolCall(assistantMessage, "choose_move");
        const index = action?.args ? indexFromMove(action.args.row, action.args.col) : -1;
        const valid = Boolean(action?.call) && isLegalMove(board, index);
        const result = valid
          ? {
              ok: true,
              message: `Move ${moveFromIndex(index).row},${moveFromIndex(index).col} is legal.`,
            }
          : {
              ok: false,
              error: action?.error || "The move is missing, occupied, or invalid.",
              retry: attempt < 3,
            };

        this.messages.push({
          role: "tool",
          tool_call_id: action?.call?.id || `local-validation-${attempt}`,
          content: JSON.stringify(result),
        });

        if (valid) return index;
      }

      throw new Error("DeepSeek did not produce a legal move after three attempts.");
    },
  };
  return agent;
}
