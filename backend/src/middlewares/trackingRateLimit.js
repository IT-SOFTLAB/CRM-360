const buckets = new Map();

// Periodic cleanup to prevent unbounded memory growth
const cleanupInterval = setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of buckets.entries()) {
    if (entry.resetAt <= now) {
      buckets.delete(key);
    }
  }
}, 5 * 60 * 1000);

if (typeof cleanupInterval.unref === "function") {
  cleanupInterval.unref();
}

function createTrackingRateLimiter({ windowMs = 60 * 1000, maxRequests = 120 } = {}) {
  return (req, res, next) => {
    const forwarded = req.headers["x-forwarded-for"];
    const clientIp =
      (typeof forwarded === "string" ? forwarded.split(",")[0].trim() : null) ||
      req.ip ||
      req.socket?.remoteAddress ||
      "unknown";

    const key = `${req.baseUrl}:${clientIp}`;
    const now = Date.now();
    const current = buckets.get(key);

    if (!current || current.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    current.count += 1;
    if (current.count > maxRequests) {
      return res.status(429).json({
        success: false,
        message: "Too many tracking requests. Please try again later.",
      });
    }

    return next();
  };
}

module.exports = { createTrackingRateLimiter };