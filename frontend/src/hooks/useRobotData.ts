import { useEffect, useState, useCallback } from 'react'
import { useAppSelector, useAppDispatch } from '@/store/hooks'
import { updateRobot, setRobots } from '@/store/slices/robotsSlice'
import { useWebSocket } from './useWebSocket'
import api from '@/services/api'
import type { RobotUpdate } from '@/types/robot.types'

export function useRobotData() {
  const dispatch = useAppDispatch()
  const robots = useAppSelector((state) => state.robots.robots)
  const { on } = useWebSocket()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchRobots = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await api.get('/robots')
      const data = response.data?.data ?? response.data
      if (Array.isArray(data)) {
        dispatch(setRobots(data))
      }
    } catch (err) {
      console.error('Failed to fetch robots:', err)
      setError('Failed to load robot data')
    } finally {
      setLoading(false)
    }
  }, [dispatch])

  useEffect(() => {
    fetchRobots()
  }, [fetchRobots])

  useEffect(() => {
    const cleanup = on('robot:update', (data: unknown) => {
      dispatch(updateRobot(data as RobotUpdate))
    })
    return cleanup
  }, [on, dispatch])

  const sendCommand = useCallback(async (robotId: string, command: string) => {
    try {
      const response = await api.post(`/robots/${robotId}/command`, { command })
      const updated = response.data?.data ?? response.data
      if (updated) {
        dispatch(updateRobot(updated))
      }
      return updated
    } catch (err) {
      console.error(`Failed to send command ${command} to robot ${robotId}:`, err)
      throw err
    }
  }, [dispatch])

  const activeRobots = robots.filter((r) => r.status === 'active')
  const idleRobots = robots.filter((r) => r.status === 'idle')
  const chargingRobots = robots.filter((r) => r.status === 'charging')
  const errorRobots = robots.filter((r) => r.status === 'error')

  return {
    robots,
    activeRobots,
    idleRobots,
    chargingRobots,
    errorRobots,
    totalRobots: robots.length,
    onlineCount: robots.filter((r) => r.status !== 'offline').length,
    loading,
    error,
    sendCommand,
    refetch: fetchRobots,
  }
}
