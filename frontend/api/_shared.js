const RATE_LIMIT_LUA = `
local current = redis.call("INCR", KEYS[1])
if current == 1 then
  redis.call("EXPIRE", KEYS[1], tonumber(ARGV[1]))
end
return current
`;

const MAX_MEMORY_ENTRIES = 5000;

/**
 * Extract the best-effort caller IP across Vercel headers and Vite dev sockets.
 */
export function getClientIp(request) {
  const forwarded = request?.headers?.["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.length > 0) {
    return forwarded.split(",")[0].trim() || "unknown";
  }
  const realIp = request?.headers?.["x-real-ip"];
  if (typeof realIp === "string" && realIp.trim()) {
    return realIp.trim();
  }
  const remote = request?.socket?.remoteAddress;
  return typeof remote === "string" && remote.trim() ? remote.trim() : "unknown";
}

export function createRateLimitError(message = "Too many requests. Try again later.") {
  const error = new Error(message);
  error.status = 429;
  return error;
}

function pruneExpired(store, now) {
  for (const [k, entry] of store.entries()) {
    if (!entry || now > entry.resetAt) {
      store.delete(k);
    }
  }
}

export function checkMemoryRateLimit(store, key, windowMs, limit, message) {
  const now = Date.now();
  const id = key || "unknown";

  if (store.size >= MAX_MEMORY_ENTRIES) {
    pruneExpired(store, now);
    if (store.size >= MAX_MEMORY_ENTRIES) {
      const oldestKey = store.keys().next().value;
      if (oldestKey !== undefined) store.delete(oldestKey);
    }
  }

  let entry = store.get(id);
  if (!entry || now > entry.resetAt) {
    entry = { count: 0, resetAt: now + windowMs };
    store.set(id, entry);
  }

  entry.count += 1;
  if (entry.count > limit) {
    throw createRateLimitError(message);
  }
}

export async function bumpRedisWindow(redis, key, ttlSeconds, limit, message) {
  let count;
  if (typeof redis.eval === "function") {
    count = Number(await redis.eval(RATE_LIMIT_LUA, [key], [String(ttlSeconds)]));
  } else {
    count = Number(await redis.incr(key));
    if (count === 1) await redis.expire(key, ttlSeconds);
  }

  if (count > limit) {
    throw createRateLimitError(message);
  }
}

export async function enforceRateLimit({
  redis,
  redisKey,
  ttlSeconds,
  windowMs,
  limit,
  memoryStore,
  memoryKey,
  message,
}) {
  if (redis) {
    try {
      await bumpRedisWindow(redis, redisKey, ttlSeconds, limit, message);
      return;
    } catch (error) {
      if (error?.status === 429) throw error;
      // Fall back to bounded in-memory limiting if Redis is temporarily unreachable.
    }
  }
  if (memoryStore) {
    checkMemoryRateLimit(memoryStore, memoryKey, windowMs, limit, message);
  }
}

export function isValidEmail(email) {
  if (typeof email !== "string" || email.length > 200) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}
