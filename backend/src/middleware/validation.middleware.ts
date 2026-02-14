import { Request, Response, NextFunction } from 'express'
import { errorResponse } from '../utils/responses'

/**
 * Request body validation middleware factory.
 * Checks that all specified fields are present and non-empty in req.body.
 *
 * Usage:
 *   router.post('/login', validateBody(['email', 'password']), loginHandler)
 */
export function validateBody(requiredFields: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.body || typeof req.body !== 'object') {
      res.status(400).json(errorResponse('Request body is required'))
      return
    }

    const missing = requiredFields.filter((f) => {
      const value = req.body[f]
      return value === undefined || value === null || value === ''
    })

    if (missing.length > 0) {
      res.status(400).json(errorResponse(`Missing required fields: ${missing.join(', ')}`))
      return
    }

    next()
  }
}

/**
 * Query parameter validation middleware factory.
 * Validates that if a query parameter is present, it is one of the allowed values.
 *
 * Usage:
 *   router.get('/alerts', validateQuery({ severity: ['critical', 'warning', 'info'] }), handler)
 */
export function validateQuery(allowedValues: Record<string, string[]>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    for (const [param, allowed] of Object.entries(allowedValues)) {
      const value = req.query[param] as string | undefined
      if (value && !allowed.includes(value)) {
        res.status(400).json(
          errorResponse(`Invalid value for '${param}'. Allowed values: ${allowed.join(', ')}`)
        )
        return
      }
    }

    next()
  }
}
