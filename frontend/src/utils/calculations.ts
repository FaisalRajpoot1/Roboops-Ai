import type { Position } from '@/types/robot.types'

export function getDistance(a: Position, b: Position): number {
  return Math.sqrt(
    Math.pow(b.x - a.x, 2) +
    Math.pow(b.y - a.y, 2) +
    Math.pow(b.z - a.z, 2)
  )
}

export function estimateDeliveryTime(distance: number, speed: number): number {
  if (speed <= 0) return Infinity
  return Math.ceil(distance / speed)
}

export function calculateHealthScore(metrics: {
  apiResponseTime: number
  wsConnected: boolean
  dbQueryTime: number
  simulationFps: number
}): number {
  let score = 100

  if (metrics.apiResponseTime > 100) score -= 20
  else if (metrics.apiResponseTime > 50) score -= 10

  if (!metrics.wsConnected) score -= 30

  if (metrics.dbQueryTime > 100) score -= 20
  else if (metrics.dbQueryTime > 50) score -= 10

  if (metrics.simulationFps < 30) score -= 20
  else if (metrics.simulationFps < 50) score -= 10

  return Math.max(0, score)
}
