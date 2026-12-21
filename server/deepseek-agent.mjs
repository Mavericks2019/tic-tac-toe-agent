import { BOARD_CELLS, BOARD_SIZE, indexFromMove, isLegalMove } from "../src/game.js";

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

export function createSystemMessage(symbol, modelName) {
  return {
    role: "system",
    content: [
      "You are a Gomoku agent in a model-vs-model match.",
      `You play as ${symbol} on a ${BOARD_SIZE}x${BOARD_SIZE} board.`,
      `Your model label is ${modelName}.`,
      "Five consecutive stones in any horizontal, vertical, or diagonal direction win.",
      "Analyze immediate wins, forced blocks, open fours, open threes, forks, and the opponent's threats.",
      "Reply with exactly one JSON object and no Markdown.",
      'The JSON shape is {"row": number, "col": number, "reason": "short explanation"}.',
      `Rows and columns are zero-based integers from 0 to ${BOARD_SIZE - 1}.`,
      "Choose an empty square from the current board.",
    ].join(" "),
  };
}

function parseMove(content) {
  const text = content.trim().replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start < 0 || end <= start) throw new Error("DeepSeek did not return valid JSON");
    try {
      parsed = JSON.parse(text.slice(start, end + 1));
    } catch {
      throw new Error("DeepSeek did not return valid JSON");
    }
  }

  const row = Number(parsed?.row);
  const col = Number(parsed?.col);
  if (!Number.isInteger(row) || !Number.isInteger(col)) {
    throw new Error("JSON must contain integer row and col fields");
  }
  if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) {
    throw new Error(`row and col must be between 0 and ${BOARD_SIZE - 1}`);
  }
  return {
    row,
    col,
    reason: typeof parsed.reason === "string" ? parsed.reason.replace(/\s+/g, " ").slice(0, 240) : "",
  };
}

function correctionMessage(board, problem) {
  return {
    role: "user",
    content: [
      "Your previous answer could not be used.",
      `Problem: ${problem}`,
      "Choose another legal empty square on the same board.",
      'Return exactly one JSON object in the form {"row": number, "col": number, "reason": "short explanation"}.',
      `Board JSON: ${JSON.stringify(board)}`,
    ].join("\n"),
  };
}

export class DeepSeekAgent {
  constructor({
    name,
    symbol,
    model,
    apiKey,
    endpoint = "https://api.deepseek.com/chat/completions",
    thinking = "disabled",
    reasoningEffort = "none",
    maxTokens = 1200,
    timeoutMs = 180000,
  }) {
    this.name = name || model;
    this.symbol = symbol;
    this.model = model;
    this.apiKey = apiKey;
    this.endpoint = endpoint;
    this.thinking = thinking;
    this.reasoningEffort = reasoningEffort;
    this.maxTokens = maxTokens;
    this.timeoutMs = timeoutMs;
    this.reset();
  }

  reset() {
    this.messages = [createSystemMessage(this.symbol, this.model)];
  }

  async request(messages) {
    if (!this.apiKey) throw new Error(`${this.name} is missing DEEPSEEK_API_KEY`);
    const response = await fetch(this.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      signal: AbortSignal.timeout(this.timeoutMs),
      body: JSON.stringify({
        model: this.model,
        messages,
        response_format: { type: "json_object" },
        thinking: { type: this.thinking },
        reasoning_effort: this.reasoningEffort,
        max_tokens: this.maxTokens,
      }),
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data?.error?.message || `${this.name} returned HTTP ${response.status}`);
    }
    const message = data.choices?.[0]?.message;
    if (!message || typeof message.content !== "string") {
      throw new Error(`${this.name} returned an empty response`);
    }
    return { message, model: data.model || this.model, usage: data.usage || null };
  }

  async chooseMove(board, { appendUser = true, maxAttempts = 3, context = "" } = {}) {
    if (!Array.isArray(board) || board.length !== BOARD_CELLS) {
      throw new Error(`board must contain ${BOARD_CELLS} cells`);
    }
    if (board.some((cell) => !["", "X", "O"].includes(cell))) {
      throw new Error("board contains an invalid cell");
    }

    if (appendUser) {
      this.messages.push({
        role: "user",
        content: [
          `Choose a move for ${this.symbol}.`,
          context,
          "The board uses X and O for stones, and . for an empty cell.",
          `Current board:\n${boardToText(board)}`,
          `Board JSON: ${JSON.stringify(board)}`,
        ].filter(Boolean).join("\n"),
      });
    }

    const attempts = [];
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const result = await this.request(this.messages);
      this.messages.push({ role: "assistant", content: result.message.content });
      try {
        const move = parseMove(result.message.content);
        const index = indexFromMove(move.row, move.col);
        if (!isLegalMove(board, index)) throw new Error("The selected square is occupied");
        attempts.push({ attempt, content: result.message.content, accepted: true });
        return {
          move,
          index,
          model: result.model,
          messages: this.messages,
          trace: { attempts, usage: result.usage },
        };
      } catch (error) {
        attempts.push({ attempt, content: result.message.content, accepted: false, error: error.message });
        if (attempt === maxAttempts) {
          throw new Error(`${this.name} failed to choose a legal move: ${error.message}`);
        }
        this.messages.push(correctionMessage(board, error.message));
      }
    }
    throw new Error(`${this.name} did not produce a move`);
  }
}
