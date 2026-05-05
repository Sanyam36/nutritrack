const asyncHandler = require("../middleware/asyncHandler");
const { AppError, sendSuccess } = require("../utils/response");

const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
const DEFAULT_ANTHROPIC_MODEL = "claude-sonnet-4-20250514";
const MAX_MESSAGE_PAYLOAD_CHARS = 120000;

function extractTextContent(payload) {
  if (!Array.isArray(payload?.content)) {
    return "";
  }

  return payload.content
    .filter((block) => block?.type === "text" && typeof block.text === "string")
    .map((block) => block.text.trim())
    .filter(Boolean)
    .join("\n\n");
}

const createMessage = asyncHandler(async (req, res) => {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new AppError("AI features are not configured on the server yet.", 503);
  }

  const messages = Array.isArray(req.body.messages) ? req.body.messages : [];
  if (!messages.length) {
    throw new AppError("At least one AI message is required.", 422);
  }

  const serializedMessages = JSON.stringify(messages);
  if (serializedMessages.length > MAX_MESSAGE_PAYLOAD_CHARS) {
    throw new AppError("AI request is too large.", 413);
  }

  const response = await fetch(ANTHROPIC_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || DEFAULT_ANTHROPIC_MODEL,
      max_tokens: req.body.maxTokens || 1000,
      messages,
    }),
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const upstreamMessage =
      payload?.error?.message ||
      payload?.message ||
      "Anthropic request failed.";
    throw new AppError(upstreamMessage, response.status === 429 ? 429 : 502);
  }

  const text = extractTextContent(payload);
  if (!text) {
    throw new AppError("AI response came back empty.", 502);
  }

  return sendSuccess(
    res,
    {
      text,
      model: payload?.model || process.env.ANTHROPIC_MODEL || DEFAULT_ANTHROPIC_MODEL,
    },
    "AI response generated successfully."
  );
});

module.exports = {
  createMessage,
};
