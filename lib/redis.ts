import "server-only";

import { Redis } from "@upstash/redis";
import { Ratelimit } from "@upstash/ratelimit";

// Connect to your Upstash Redis database.
const redis = Redis.fromEnv();

// Create the enquiry submission rate limiter.
export const enquiryRateLimiter = new Ratelimit({
  redis,

  // Allow 5 requests within a rolling 10-minute window.
  limiter: Ratelimit.slidingWindow(5, "10 m"),

  // Keep rate-limit analytics disabled for now.
  analytics: false,

  // Give this rate limiter its own Redis key namespace.
  prefix: "ai-lead-intake:enquiry-submissions",
});
