import { generateKuroReply } from "./kuroChat.js";
import { createGuestbookRedis } from "./guestbookStore.js";
import { enforceRateLimit, getClientIp } from "./_shared.js";

// Portfolio demos + tip chips burn through messages fast; keep a burst
// cap so scrapers can't flood Groq, but don't throttle normal chatting.
const CHAT_RATE_LIMIT_HOUR = 120;
const CHAT_RATE_LIMIT_MINUTE = 25;
const CHAT_RATE_HOUR_MS = 60 * 60 * 1000;
const CHAT_RATE_MINUTE_MS = 60 * 1000;
const CHAT_RATE_MESSAGE = "Too many messages. Try again in a bit.";
const memoryHourLimits = new Map();
const memoryMinuteLimits = new Map();

export { getClientIp };

export async function checkChatRateLimit(ip) {
  const redis = createGuestbookRedis();
  const id = ip || "unknown";

  // Minute first so abusers get a short cooldown instead of burning the hour budget.
  await enforceRateLimit({
    redis,
    redisKey: `chat:rate:m:${id}`,
    ttlSeconds: 60,
    windowMs: CHAT_RATE_MINUTE_MS,
    limit: CHAT_RATE_LIMIT_MINUTE,
    memoryStore: memoryMinuteLimits,
    memoryKey: id,
    message: CHAT_RATE_MESSAGE,
  });

  await enforceRateLimit({
    redis,
    redisKey: `chat:rate:h:${id}`,
    ttlSeconds: 3600,
    windowMs: CHAT_RATE_HOUR_MS,
    limit: CHAT_RATE_LIMIT_HOUR,
    memoryStore: memoryHourLimits,
    memoryKey: id,
    message: CHAT_RATE_MESSAGE,
  });
}

export async function handleChatRequest(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const { message, history, currentPath, siteState, forceLlm } = req.body || {};

  try {
    await checkChatRateLimit(getClientIp(req));
    // The router answers basics before any model call; `forceLlm` is the "Ask the AI" chip.
    const result = await generateKuroReply(
      { message, history, currentPath, siteState, forceLlm: forceLlm === true },
      process.env.GROQ_API_KEY,
    );
    res.status(200).json(result);
  } catch (error) {
    const status = error.status || 500;
    let message = error.message || "Generation failed";
    // Never leak raw upstream / stack details to the client.
    if (
      status >= 500 &&
      !/not configured|snag|busy|too many/i.test(message)
    ) {
      message = "Kuro hit a snag talking to the model. Try again shortly.";
    }
    res.status(status).json({ error: message });
  }
}

export default async function handler(req, res) {
  return handleChatRequest(req, res);
}
