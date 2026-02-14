import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import compression from 'compression'
import { environment } from './config/environment'
import { requestLogger } from './middleware/logger.middleware'
import { responseTimeTracker } from './middleware/responseTime.middleware'
import { errorHandler } from './middleware/errorHandler.middleware'
import { generalLimiter, authLimiter } from './middleware/rateLimiter.middleware'
import routes from './routes'

const app = express()

// Security headers
app.use(helmet())

// CORS
app.use(
  cors({
    origin: environment.corsOrigin,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
)

// Compression
app.use(compression())

// Body parsing
app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true, limit: '10mb' }))

// Request logging
app.use(requestLogger)

// Track API response times (last 100 requests)
app.use(responseTimeTracker)

// Rate limiting - stricter limiter on auth routes, general limiter on all API routes
app.use('/api/auth', authLimiter)
app.use('/api', generalLimiter)

// API routes
app.use('/api', routes)

// Error handling (must be last)
app.use(errorHandler)

export { app }
