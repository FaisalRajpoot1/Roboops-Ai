import { Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { successResponse, errorResponse } from '../utils/responses'
import { logger } from '../config/logger'
import { auditService } from '../services/audit.service'
import type { AuthenticatedRequest } from '../types/api.types'

// ── Demo users (no real DB needed) ────────────────────────────────────────

interface DemoUser {
  id: string
  email: string
  password: string
  name: string
  role: 'admin' | 'operator' | 'viewer'
}

const DEMO_USERS: DemoUser[] = [
  { id: 'user-1', email: 'admin@roboops.ai', password: 'admin123', name: 'Admin User', role: 'admin' },
  { id: 'user-2', email: 'operator@roboops.ai', password: 'operator123', name: 'Floor Operator', role: 'operator' },
  { id: 'user-3', email: 'viewer@roboops.ai', password: 'viewer123', name: 'Dashboard Viewer', role: 'viewer' },
]

const JWT_SECRET = process.env.JWT_SECRET || 'roboops-dev-secret'
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '15m'
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'roboops-dev-refresh-secret'
const JWT_REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || '7d'

// ── Helpers ───────────────────────────────────────────────────────────────

function sanitizeUser(user: DemoUser) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  }
}

function generateToken(user: DemoUser): string {
  const payload = { id: user.id, email: user.email, role: user.role }
  // Use type assertion to handle strict JWT typing
  return (jwt.sign as Function)(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN })
}

function generateRefreshToken(user: DemoUser): string {
  const payload = { id: user.id, email: user.email, role: user.role }
  return (jwt.sign as Function)(payload, JWT_REFRESH_SECRET, { expiresIn: JWT_REFRESH_EXPIRES_IN })
}

// ── Controllers ───────────────────────────────────────────────────────────

/**
 * POST /login - Authenticate with email and password
 */
export const login = (req: Request, res: Response): void => {
  try {
    const { email, password } = req.body

    if (!email || !password) {
      res.status(400).json(errorResponse('Email and password are required', 400))
      return
    }

    const user = DEMO_USERS.find((u) => u.email === email && u.password === password)

    if (!user) {
      logger.warn(`Login failed for email: ${email}`)
      res.status(401).json(errorResponse('Invalid email or password', 401))
      return
    }

    const token = generateToken(user)
    const refreshToken = generateRefreshToken(user)

    logger.info(`User logged in: ${user.email} (${user.role})`)
    auditService.log({ action: 'login', category: 'auth', details: `User logged in: ${user.email}`, userId: user.id, userName: user.name, userRole: user.role })
    res.json(successResponse({
      user: sanitizeUser(user),
      token,
      refreshToken,
    }, 'Login successful'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Login error', { error: message })
    res.status(500).json(errorResponse('Login failed', 500))
  }
}

/**
 * GET /profile - Get current user's profile from JWT token
 */
export const getProfile = (req: Request, res: Response): void => {
  try {
    const authReq = req as AuthenticatedRequest

    if (!authReq.user) {
      res.status(401).json(errorResponse('Not authenticated', 401))
      return
    }

    const user = DEMO_USERS.find((u) => u.id === authReq.user!.id)

    if (!user) {
      res.status(404).json(errorResponse('User not found', 404))
      return
    }

    logger.info(`Profile retrieved for: ${user.email}`)
    res.json(successResponse(sanitizeUser(user), 'Profile retrieved successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to get profile', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve profile', 500))
  }
}

/**
 * POST /register - Register a new user (demo: just returns success with a user object)
 */
export const register = (req: Request, res: Response): void => {
  try {
    const { email, password, name } = req.body

    if (!email || !password || !name) {
      res.status(400).json(errorResponse('Email, password, and name are required', 400))
      return
    }

    // Check if email already exists
    const existing = DEMO_USERS.find((u) => u.email === email)
    if (existing) {
      res.status(409).json(errorResponse('A user with this email already exists', 409))
      return
    }

    // For demo purposes, create a new user object (not persisted across restarts)
    const newUser: DemoUser = {
      id: `user-${Date.now()}`,
      email,
      password,
      name,
      role: 'viewer', // New users default to viewer role
    }

    DEMO_USERS.push(newUser)

    const token = generateToken(newUser)
    const refreshToken = generateRefreshToken(newUser)

    logger.info(`New user registered: ${newUser.email}`)
    auditService.log({ action: 'register', category: 'auth', details: `New user registered: ${newUser.email}`, userId: newUser.id, userName: newUser.name, userRole: newUser.role })
    res.status(201).json(successResponse({
      user: sanitizeUser(newUser),
      token,
      refreshToken,
    }, 'Registration successful'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Registration error', { error: message })
    res.status(500).json(errorResponse('Registration failed', 500))
  }
}

/**
 * POST /refresh - Issue new access and refresh tokens using a valid refresh token
 */
export const refreshToken = (req: Request, res: Response): void => {
  try {
    const { refreshToken: token } = req.body

    if (!token) {
      res.status(400).json(errorResponse('Refresh token is required', 400))
      return
    }

    // Verify the refresh token
    const decoded = jwt.verify(token, JWT_REFRESH_SECRET) as {
      id: string
      email: string
      role: 'admin' | 'operator' | 'viewer'
    }

    // Ensure the user still exists
    const user = DEMO_USERS.find((u) => u.id === decoded.id)

    if (!user) {
      res.status(401).json(errorResponse('User no longer exists', 401))
      return
    }

    // Issue fresh tokens
    const newAccessToken = generateToken(user)
    const newRefreshToken = generateRefreshToken(user)

    logger.info(`Token refreshed for: ${user.email}`)
    res.json(successResponse({
      token: newAccessToken,
      refreshToken: newRefreshToken,
    }, 'Token refreshed successfully'))
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      logger.warn('Refresh token expired')
      res.status(401).json(errorResponse('Refresh token has expired', 401))
      return
    }

    if (err instanceof jwt.JsonWebTokenError) {
      logger.warn('Invalid refresh token', { error: err.message })
      res.status(401).json(errorResponse('Invalid refresh token', 401))
      return
    }

    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Token refresh error', { error: message })
    res.status(500).json(errorResponse('Token refresh failed', 500))
  }
}

/**
 * POST /reset-password - Reset a user's password (demo: direct reset without email verification)
 */
export const resetPassword = (req: Request, res: Response): void => {
  try {
    const { email, newPassword } = req.body

    if (!email || !newPassword) {
      res.status(400).json(errorResponse('Email and new password are required', 400))
      return
    }

    if (newPassword.length < 6) {
      res.status(400).json(errorResponse('Password must be at least 6 characters', 400))
      return
    }

    const user = DEMO_USERS.find((u) => u.email === email)

    if (!user) {
      // For security, don't reveal whether the email exists.
      // But for the demo, we return success either way.
      logger.warn(`Password reset attempted for non-existent email: ${email}`)
      res.json(successResponse(null, 'If an account with that email exists, the password has been reset'))
      return
    }

    // Update the password in memory (demo only)
    user.password = newPassword

    logger.info(`Password reset for: ${user.email}`)
    res.json(successResponse(null, 'If an account with that email exists, the password has been reset'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Password reset error', { error: message })
    res.status(500).json(errorResponse('Password reset failed', 500))
  }
}
