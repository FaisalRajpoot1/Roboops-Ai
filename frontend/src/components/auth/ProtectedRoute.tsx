import { useEffect, useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'
import { Bot } from 'lucide-react'
import api from '@/services/api'
import { useAppDispatch } from '@/store/hooks'
import { setCredentials } from '@/store/slices/authSlice'

interface ProtectedRouteProps {
  roles?: string[]
}

export default function ProtectedRoute({ roles }: ProtectedRouteProps) {
  const { isAuthenticated, user } = useAuth()
  const dispatch = useAppDispatch()
  const location = useLocation()
  const [status, setStatus] = useState<'loading' | 'authenticated' | 'unauthenticated'>('loading')

  useEffect(() => {
    const verify = async () => {
      const token = localStorage.getItem('token')

      if (!token) {
        setStatus('unauthenticated')
        return
      }

      // If we already have the user in Redux, skip the API call
      if (isAuthenticated && user) {
        setStatus('authenticated')
        return
      }

      // Token exists but no user in Redux -- verify with backend
      try {
        const response = await api.get('/auth/profile')
        const userData = response.data?.data ?? response.data
        if (userData) {
          dispatch(setCredentials({ user: userData, token }))
          setStatus('authenticated')
        } else {
          localStorage.removeItem('token')
          setStatus('unauthenticated')
        }
      } catch {
        localStorage.removeItem('token')
        setStatus('unauthenticated')
      }
    }

    verify()
  }, [isAuthenticated, user, dispatch])

  // Loading state
  if (status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-center space-y-4">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10">
            <Bot className="h-9 w-9 text-primary animate-pulse" />
          </div>
          <div className="space-y-2">
            <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            <p className="text-sm text-muted-foreground">Verifying session...</p>
          </div>
        </div>
      </div>
    )
  }

  // Not authenticated
  if (status === 'unauthenticated') {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  // Role-based access control
  if (roles && roles.length > 0 && user) {
    const userRole = user.role?.toLowerCase()
    const allowedRoles = roles.map((r) => r.toLowerCase())
    if (!allowedRoles.includes(userRole)) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-background">
          <div className="text-center space-y-4 max-w-md px-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-destructive/10">
              <span className="text-3xl">&#128274;</span>
            </div>
            <h2 className="text-xl font-bold text-foreground">Access Denied</h2>
            <p className="text-sm text-muted-foreground">
              You don't have permission to access this page. Required role: {roles.join(' or ')}.
              Your current role is: {user.role}.
            </p>
          </div>
        </div>
      )
    }
  }

  return <Outlet />
}
