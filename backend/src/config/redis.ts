import Redis, { type RedisOptions } from 'ioredis'
import { environment } from './environment'
import { logger } from './logger'

const redisOptions: RedisOptions = {
  host: environment.redis.host,
  port: environment.redis.port,
  password: environment.redis.password || undefined,
  maxRetriesPerRequest: 3,
  retryStrategy(times: number): number | null {
    if (times > 3) {
      logger.error('Redis: max retry attempts reached, giving up')
      return null
    }
    const delay = Math.min(times * 200, 2000)
    logger.warn(`Redis: retrying connection in ${delay}ms (attempt ${times})`)
    return delay
  },
  lazyConnect: true,
}

export const redisClient = new Redis(redisOptions)

redisClient.on('connect', () => {
  logger.info('Redis: connected successfully')
})

redisClient.on('ready', () => {
  logger.info('Redis: ready to accept commands')
})

redisClient.on('error', (err: Error) => {
  logger.error(`Redis: connection error - ${err.message}`)
})

redisClient.on('close', () => {
  logger.warn('Redis: connection closed')
})
