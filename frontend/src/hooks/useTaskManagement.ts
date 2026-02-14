import { useEffect, useCallback, useState } from 'react'
import { useAppSelector, useAppDispatch } from '@/store/hooks'
import { addTask, updateTask, removeTask, setTasks, setActiveTab } from '@/store/slices/tasksSlice'
import { useWebSocket } from './useWebSocket'
import api from '@/services/api'
import type { Task, CreateTaskPayload, TaskTab } from '@/types/task.types'

export function useTaskManagement() {
  const dispatch = useAppDispatch()
  const { tasks, activeTab } = useAppSelector((state) => state.tasks)
  const { on } = useWebSocket()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchTasks = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await api.get('/tasks')
      const data = response.data?.data ?? response.data
      if (Array.isArray(data)) {
        dispatch(setTasks(data))
      }
    } catch (err) {
      console.error('Failed to fetch tasks:', err)
      setError('Failed to load tasks')
    } finally {
      setLoading(false)
    }
  }, [dispatch])

  useEffect(() => {
    fetchTasks()
  }, [fetchTasks])

  useEffect(() => {
    const cleanupUpdate = on('task:update', (data: unknown) => {
      dispatch(updateTask(data as Task))
    })
    const cleanupCreated = on('task:created', (data: unknown) => {
      dispatch(addTask(data as Task))
    })
    return () => {
      cleanupUpdate?.()
      cleanupCreated?.()
    }
  }, [on, dispatch])

  const createTask = useCallback(async (payload: CreateTaskPayload) => {
    const response = await api.post('/tasks', payload)
    const data = response.data?.data ?? response.data
    dispatch(addTask(data))
    return data
  }, [dispatch])

  const cancelTask = useCallback(async (taskId: string) => {
    try {
      await api.delete(`/tasks/${taskId}`)
      dispatch(removeTask(taskId))
    } catch (err) {
      console.error('Failed to cancel task:', err)
      throw err
    }
  }, [dispatch])

  const updateTaskById = useCallback(async (taskId: string, updates: Partial<Task>) => {
    try {
      const response = await api.put(`/tasks/${taskId}`, updates)
      const data = response.data?.data ?? response.data
      dispatch(updateTask(data))
      return data
    } catch (err) {
      console.error('Failed to update task:', err)
      throw err
    }
  }, [dispatch])

  const changeTab = useCallback((tab: TaskTab) => {
    dispatch(setActiveTab(tab))
  }, [dispatch])

  const activeTasks = tasks.filter((t) => t.status === 'in_progress' || t.status === 'active')
  const pendingTasks = tasks.filter((t) => t.status === 'pending' || t.status === 'assigned')
  const completedTasks = tasks.filter((t) => t.status === 'completed')
  const failedTasks = tasks.filter((t) => t.status === 'failed' || t.status === 'cancelled')

  return {
    tasks,
    activeTasks,
    pendingTasks,
    completedTasks,
    failedTasks,
    activeTab,
    loading,
    error,
    createTask,
    cancelTask,
    updateTask: updateTaskById,
    changeTab,
    refetch: fetchTasks,
  }
}
