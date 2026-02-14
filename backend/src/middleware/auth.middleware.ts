import { Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'
import { errorResponse } from '../utils/responses'
import { logger } from '../config/logger'
import type { AuthenticatedRequest } from '../types/api.types'

const JWT_SECRET = process.env.JWT_SECRET || 'roboops-dev-secret'

interface JwtPayload {
  id: string
  email: string
  role: 'admin' | 'operator' | 'viewer'
  iat?: number
  exp?: number
}

/**
 * JWT authentication middleware.
 * Extracts Bearer token from the Authorization header, verifies it,
 * and attaches the decoded user to req.user.
 *
 * Use this middleware on protected routes only.
 */
export function authenticate(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  try {
    const authHeader = req.headers.authorization

    if (!authHeader) {
      res.status(401).json(errorResponse('Authorization header is required', 401))
      return
    }

    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json(errorResponse('Authorization header must use Bearer scheme', 401))
      return
    }

    const token = authHeader.slice(7) // Remove 'Bearer ' prefix

    if (!token) {
      res.status(401).json(errorResponse('Token is required', 401))
      return
    }

    const decoded = jwt.verify(token, JWT_SECRET) as JwtPayload

    req.user = {
      id: decoded.id,
      email: decoded.email,
      role: decoded.role,
    }

    next()
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      logger.warn('JWT token expired')
      res.status(401).json(errorResponse('Token has expired', 401))
      return
    }

    if (err instanceof jwt.JsonWebTokenError) {
      logger.warn('Invalid JWT token', { error: err.message })
      res.status(401).json(errorResponse('Invalid token', 401))
      return
    }

    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Authentication error', { error: message })
    res.status(500).json(errorResponse('Authentication failed', 500))
  }
}

/**
 * Role-based authorization middleware factory.
 * Must be used after the authenticate middleware.
 *
 * Example: router.get('/admin', authenticate, authorize('admin'), handler)
 */
export function authorize(...allowedRoles: Array<'admin' | 'operator' | 'viewer'>) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json(errorResponse('Not authenticated', 401))
      return
    }

    if (!allowedRoles.includes(req.user.role)) {
      logger.warn(`Authorization denied for user ${req.user.email} (role: ${req.user.role})`)
      res.status(403).json(errorResponse('Insufficient permissions', 403))
      return
    }

    next()
  }
}
