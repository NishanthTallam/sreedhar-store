import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

const memoryBuckets = new Map<string, { count: number; resetAt: number }>();

let deliveryLimiter: Ratelimit | null = null;

function getDeliveryRatelimit(): Ratelimit | null {
  if (deliveryLimiter) return deliveryLimiter;
  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
    return null;
  }
  try {
    const redis = new Redis({
      url: process.env.UPSTASH_REDIS_REST_URL,
      token: process.env.UPSTASH_REDIS_REST_TOKEN,
    });
    deliveryLimiter = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(40, "1 m"),
      prefix: "ratelimit:delivery",
    });
    return deliveryLimiter;
  } catch {
    return null;
  }
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  return "anonymous";
}

export async function checkDeliveryRateLimit(
  req: Request,
  bucket: string
): Promise<{ allowed: boolean; remaining: number }> {
  const ip = getClientIp(req);
  const identifier = `${bucket}:${ip}`;

  const limiter = getDeliveryRatelimit();
  if (limiter) {
    try {
      const result = await limiter.limit(identifier);
      return { allowed: result.success, remaining: result.remaining };
    } catch (error) {
      console.warn("[RATELIMIT] Redis limit check failed, using memory fallback:", error);
    }
  }

  // Fallback in-memory sliding window (40 req / min)
  const now = Date.now();
  const windowMs = 60_000;
  const maxRequests = 40;
  const existing = memoryBuckets.get(identifier);

  if (!existing || existing.resetAt <= now) {
    memoryBuckets.set(identifier, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: maxRequests - 1 };
  }

  if (existing.count >= maxRequests) {
    return { allowed: false, remaining: 0 };
  }

  existing.count += 1;
  return { allowed: true, remaining: maxRequests - existing.count };
}
