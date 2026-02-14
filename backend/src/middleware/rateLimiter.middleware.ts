import { Request, Response, NextFunction } from 'express'
import { errorResponse } from '../utils/responses'
import { logger } from '../config/logger'

// ── In-memory store for rate limiting ────────────────────────────────────

interface RateLimitEntry {
  count: number
  resetTime: number
}

const store = new Map<string, RateLimitEntry>()

// Clean up expired entries every 5 minutes to prevent memory leaks
setInterval(() => {
  const now = Date.now()
  for (const [key, entry] of store.entries()) {
    if (now > entry.resetTime) {
      store.delete(key)
    }
  }
}, 5 * 60 * 1000)

// ── Rate limiter factory ─────────────────────────────────────────────────

interface RateLimitOptions {
  /** Maximum number of requests allowed within the window */
  maxRequests: number
  /** Time window in milliseconds */
  windowMs: number
  /** Optional prefix to namespace the keys (e.g. 'auth', 'general') */
  keyPrefix?: string
}

/**
 * Creates a rate-limiting middleware.
 *
 * Usage:
 *   app.use(createRateLimiter({ maxRequests: 100, windowMs: 60_000 }))
 *   app.use('/api/auth', createRateLimiter({ maxRequests: 10, windowMs: 60_000, keyPrefix: 'auth' }))
 */
export function createRateLimiter(options: RateLimitOptions) {
  const { maxRequests, windowMs, keyPrefix = 'global' } = options

  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown'
    const key = `${keyPrefix}:${ip}`
    const now = Date.now()

    let entry = store.get(key)

    // If no entry or the window has expired, start a fresh window
    if (!entry || now > entry.resetTime) {
      entry = {
        count: 1,
        resetTime: now + windowMs,
      }
      store.set(key, entry)
      setRateLimitHeaders(res, maxRequests, maxRequests - 1, entry.resetTime)
      next()
      return
    }

    // Increment the count within the current window
    entry.count += 1

    if (entry.count > maxRequests) {
      const retryAfterSeconds = Math.ceil((entry.resetTime - now) / 1000)

      logger.warn(`Rate limit exceeded for ${ip} on ${keyPrefix} routes`, {
        ip,
        count: entry.count,
        maxRequests,
      })

      res.set('Retry-After', String(retryAfterSeconds))
      setRateLimitHeaders(res, maxRequests, 0, entry.resetTime)
      res.status(429).json(
        errorResponse(
          `Too many requests. Please try again in ${retryAfterSeconds} seconds.`,
          429
        )
      )
      return
    }

    setRateLimitHeaders(res, maxRequests, maxRequests - entry.count, entry.resetTime)
    next()
  }
}

function setRateLimitHeaders(res: Response, limit: number, remaining: number, resetTime: number) {
  res.set('X-RateLimit-Limit', String(limit))
  res.set('X-RateLimit-Remaining', String(Math.max(0, remaining)))
  res.set('X-RateLimit-Reset', String(Math.ceil(resetTime / 1000)))
}

// ── Pre-configured limiters ──────────────────────────────────────────────

/** General rate limiter: 100 requests per minute per IP */
export const generalLimiter = createRateLimiter({
  maxRequests: 100,
  windowMs: 60 * 1000,
  keyPrefix: 'general',
})

/** Strict rate limiter for auth endpoints: 10 requests per minute per IP */
export const authLimiter = createRateLimiter({
  maxRequests: 10,
  windowMs: 60 * 1000,
  keyPrefix: 'auth',
})
