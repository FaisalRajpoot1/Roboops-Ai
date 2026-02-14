import dotenv from 'dotenv'
import path from 'path'

dotenv.config({ path: path.resolve(__dirname, '../../.env') })

function getEnv(key: string, defaultValue?: string): string {
  const value = process.env[key] ?? defaultValue
  if (value === undefined) {
    throw new Error(`Missing required environment variable: ${key}`)
  }
  return value
}

function getEnvNumber(key: string, defaultValue?: number): number {
  const raw = process.env[key]
  if (raw !== undefined) {
    const parsed = parseInt(raw, 10)
    if (isNaN(parsed)) {
      throw new Error(`Environment variable ${key} must be a valid number`)
    }
    return parsed
  }
  if (defaultValue !== undefined) return defaultValue
  throw new Error(`Missing required environment variable: ${key}`)
}

export const environment = {
  port: getEnvNumber('PORT', 3001),
  nodeEnv: getEnv('NODE_ENV', 'development'),
  corsOrigin: getEnv('CORS_ORIGIN', 'http://localhost:5173'),

  db: {
    host: getEnv('DB_HOST', 'localhost'),
    port: getEnvNumber('DB_PORT', 5432),
    name: getEnv('DB_NAME', 'roboops'),
    user: getEnv('DB_USER', 'postgres'),
    password: getEnv('DB_PASSWORD', 'postgres'),
  },

  redis: {
    host: getEnv('REDIS_HOST', 'localhost'),
    port: getEnvNumber('REDIS_PORT', 6379),
    password: getEnv('REDIS_PASSWORD', ''),
  },

  jwt: {
    secret: getEnv('JWT_SECRET', 'dev-jwt-secret-change-in-production'),
    expiresIn: getEnv('JWT_EXPIRES_IN', '1h'),
    refreshSecret: getEnv('JWT_REFRESH_SECRET', 'dev-refresh-secret-change-in-production'),
    refreshExpiresIn: getEnv('JWT_REFRESH_EXPIRES_IN', '7d'),
  },

  geminiApiKey: getEnv('GEMINI_API_KEY', ''),

  get isDev(): boolean {
    return this.nodeEnv === 'development'
  },

  get isProd(): boolean {
    return this.nodeEnv === 'production'
  },
} as const
