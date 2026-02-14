import { Router } from 'express'
import { login, register, getProfile, refreshToken, resetPassword } from '../controllers/auth.controller'
import { authenticate } from '../middleware/auth.middleware'
import { validateBody } from '../middleware/validation.middleware'

const router = Router()

// POST /api/auth/login - Authenticate with email and password
router.post('/login', validateBody(['email', 'password']), login)

// POST /api/auth/register - Register a new user
router.post('/register', validateBody(['email', 'password', 'name']), register)

// POST /api/auth/refresh - Refresh access token using refresh token
router.post('/refresh', validateBody(['refreshToken']), refreshToken)

// POST /api/auth/reset-password - Reset user password (demo: direct reset)
router.post('/reset-password', validateBody(['email', 'newPassword']), resetPassword)

// GET /api/auth/profile - Get current user profile (protected)
router.get('/profile', authenticate, getProfile)

export default router
