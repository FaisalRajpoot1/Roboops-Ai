import { useEffect, useRef, useCallback } from 'react'
import { connectWebSocket, disconnectWebSocket, getSocket } from '@/services/websocket'
import { useAppDispatch } from '@/store/hooks'
import { updateRobot, updateRobotPosition, updateRobotBattery } from '@/store/slices/robotsSlice'
import { updateTask, addTask } from '@/store/slices/tasksSlice'
import { addAlert } from '@/store/slices/alertsSlice'
import { setEmergencyActive, setEmergencyInactive } from '@/store/slices/emergencySlice'
import { showAlertNotification } from '@/services/notifications'
import { playAlertSound, playEmergencySound } from '@/services/sounds'
import type { Socket } from 'socket.io-client'

export function useWebSocket() {
  const socketRef = useRef<Socket | null>(null)
  const dispatch = useAppDispatch()

  useEffect(() => {
    socketRef.current = connectWebSocket()

    const socket = socketRef.current

    // Dispatch real-time robot updates to Redux store
    const handleRobotUpdate = (data: unknown) => {
      if (data && typeof data === 'object') {
        dispatch(updateRobot(data as { id: string }))
      }
    }

    const handleRobotPosition = (data: unknown) => {
      if (data && typeof data === 'object') {
        const posData = data as { id: string; position: { x: number; y: number; z: number }; floor?: number }
        dispatch(updateRobotPosition(posData))
        if (posData.floor !== undefined) {
          dispatch(updateRobot({ id: posData.id, floor: posData.floor }))
        }
      }
    }

    const handleRobotBattery = (data: unknown) => {
      if (data && typeof data === 'object') {
        dispatch(updateRobotBattery(data as { id: string; battery: number }))
      }
    }

    const handleTaskUpdate = (data: unknown) => {
      if (data && typeof data === 'object') {
        dispatch(updateTask(data as { id: string }))
      }
    }

    const handleTaskCreated = (data: unknown) => {
      if (data && typeof data === 'object') {
        dispatch(addTask(data as any))
      }
    }

    const handleAlert = (data: unknown) => {
      if (data && typeof data === 'object') {
        const alertData = data as { id: string; severity?: string; message?: string; robotId?: string | null }
        dispatch(addAlert(alertData as any))

        // Trigger browser notification for critical/warning alerts
        if (alertData.severity === 'critical' || alertData.severity === 'warning') {
          showAlertNotification({
            severity: alertData.severity,
            message: alertData.message || 'New alert received',
            robotId: alertData.robotId,
          })
          playAlertSound()
        }
      }
    }

    const handleEmergencyUpdate = (data: unknown) => {
      if (data && typeof data === 'object') {
        const payload = data as Record<string, unknown>
        if ('activatedAt' in payload) {
          dispatch(setEmergencyActive({
            activatedAt: payload.activatedAt as string,
            pausedTasks: (payload.pausedTasks as number) ?? 0,
          }))
          playEmergencySound()
        } else if ('duration' in payload || 'resumedTasks' in payload) {
          dispatch(setEmergencyInactive())
        }
      }
    }

    socket.on('robot:update', handleRobotUpdate)
    socket.on('robot:position', handleRobotPosition)
    socket.on('robot:battery', handleRobotBattery)
    socket.on('task:update', handleTaskUpdate)
    socket.on('task:created', handleTaskCreated)
    socket.on('alert:new', handleAlert)
    socket.on('emergency:update', handleEmergencyUpdate)

    return () => {
      socket.off('robot:update', handleRobotUpdate)
      socket.off('robot:position', handleRobotPosition)
      socket.off('robot:battery', handleRobotBattery)
      socket.off('task:update', handleTaskUpdate)
      socket.off('task:created', handleTaskCreated)
      socket.off('alert:new', handleAlert)
      socket.off('emergency:update', handleEmergencyUpdate)
      disconnectWebSocket()
    }
  }, [dispatch])

  const on = useCallback((event: string, callback: (...args: unknown[]) => void) => {
    const socket = getSocket()
    if (socket) {
      socket.on(event, callback)
      return () => {
        socket.off(event, callback)
      }
    }
  }, [])

  const emit = useCallback((event: string, data?: unknown) => {
    const socket = getSocket()
    if (socket) {
      socket.emit(event, data)
    }
  }, [])

  const isConnected = socketRef.current?.connected ?? false

  return { on, emit, isConnected, socket: socketRef.current }
}
