import { useCallback, useEffect } from 'react'
import { useAppSelector, useAppDispatch } from '@/store/hooks'
import { setCredentials, logout as logoutAction } from '@/store/slices/authSlice'
import api from '@/services/api'

export function useAuth() {
  const dispatch = useAppDispatch()
  const { user, isAuthenticated, token } = useAppSelector((state) => state.auth)

  // On mount, if we have a token in localStorage, try to load the profile
  useEffect(() => {
    const storedToken = localStorage.getItem('token')
    if (storedToken && !isAuthenticated) {
      api.get('/auth/profile')
        .then((response) => {
          const userData = response.data?.data ?? response.data
          if (userData) {
            dispatch(setCredentials({ user: userData, token: storedToken }))
          }
        })
        .catch(() => {
          // Token expired or invalid, clean up
          localStorage.removeItem('token')
          localStorage.removeItem('refreshToken')
        })
    }
  }, [dispatch, isAuthenticated])

  const login = useCallback(async (email: string, password: string) => {
    const response = await api.post('/auth/login', { email, password })
    const responseData = response.data?.data ?? response.data
    const { user: userData, token: authToken, refreshToken } = responseData
    localStorage.setItem('token', authToken)
    if (refreshToken) {
      localStorage.setItem('refreshToken', refreshToken)
    }
    dispatch(setCredentials({ user: userData, token: authToken }))
    return userData
  }, [dispatch])

  const register = useCallback(async (email: string, password: string, name: string) => {
    const response = await api.post('/auth/register', { email, password, name })
    const responseData = response.data?.data ?? response.data
    const { user: userData, token: authToken, refreshToken } = responseData
    if (authToken) {
      localStorage.setItem('token', authToken)
      if (refreshToken) {
        localStorage.setItem('refreshToken', refreshToken)
      }
      dispatch(setCredentials({ user: userData, token: authToken }))
    }
    return userData
  }, [dispatch])

  const logout = useCallback(() => {
    localStorage.removeItem('token')
    localStorage.removeItem('refreshToken')
    dispatch(logoutAction())
  }, [dispatch])

  return { user, isAuthenticated, token, login, register, logout }
}
