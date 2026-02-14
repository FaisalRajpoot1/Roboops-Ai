import { Request, Response, NextFunction } from 'express'
import { logger } from '../config/logger'
import { environment } from '../config/environment'

export interface AppError extends Error {
  statusCode?: number
  isOperational?: boolean
}

export function errorHandler(
  err: AppError,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  const statusCode = err.statusCode || 500
  const message = err.message || 'Internal Server Error'

  logger.error(`[${statusCode}] ${message}`, {
    stack: err.stack,
    isOperational: err.isOperational ?? false,
  })

  const response: Record<string, unknown> = {
    success: false,
    error: message,
  }

  if (environment.isDev && err.stack) {
    response.stack = err.stack
  }

  res.status(statusCode).json(response)
}
