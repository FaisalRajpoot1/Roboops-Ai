import { Request, Response, NextFunction } from 'express'

/**
 * Simple in-memory ring buffer that stores the last N API response times (ms).
 * Used by the /api/health/detailed endpoint to compute average response time.
 */
const MAX_SAMPLES = 100
const responseTimes: number[] = []

export function responseTimeTracker(req: Request, res: Response, next: NextFunction): void {
  const start = process.hrtime.bigint()

  res.on('finish', () => {
    const end = process.hrtime.bigint()
    const durationMs = Number(end - start) / 1_000_000 // nanoseconds -> milliseconds

    responseTimes.push(Math.round(durationMs * 100) / 100)
    if (responseTimes.length > MAX_SAMPLES) {
      responseTimes.shift()
    }
  })

  next()
}

/**
 * Returns the average response time in ms over the last 100 requests.
 * Returns 0 if no samples have been collected yet.
 */
export function getAverageResponseTime(): number {
  if (responseTimes.length === 0) return 0
  const sum = responseTimes.reduce((a, b) => a + b, 0)
  return Math.round((sum / responseTimes.length) * 100) / 100
}

/**
 * Returns the raw array of recent response times.
 */
export function getResponseTimeSamples(): number[] {
  return [...responseTimes]
}
