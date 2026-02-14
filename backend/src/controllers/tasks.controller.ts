import { Request, Response } from 'express'
import { simulation } from '../services/simulation.service'
import { geminiAI } from '../services/geminiAI.service'
import { successResponse, errorResponse } from '../utils/responses'
import { logger } from '../config/logger'
import { auditService } from '../services/audit.service'
import type { TaskStatus, TaskPriority, TaskType } from '../types/task.types'

const VALID_STATUSES: TaskStatus[] = ['pending', 'assigned', 'in_progress', 'completed', 'failed', 'cancelled']
const VALID_PRIORITIES: TaskPriority[] = ['low', 'medium', 'high', 'urgent']
const VALID_TYPES: TaskType[] = ['medication', 'lab_sample', 'supplies', 'equipment']

/**
 * GET / - Retrieve all tasks with optional filters and pagination
 */
export const getAllTasks = (req: Request, res: Response): void => {
  try {
    const { status, priority, robotId, search, dateFrom, dateTo, page, limit } = req.query

    const filters: Record<string, string | undefined> = {}
    if (status && typeof status === 'string') filters.status = status
    if (priority && typeof priority === 'string') filters.priority = priority
    if (robotId && typeof robotId === 'string') filters.robotId = robotId
    if (search && typeof search === 'string') filters.search = search
    if (dateFrom && typeof dateFrom === 'string') filters.dateFrom = dateFrom
    if (dateTo && typeof dateTo === 'string') filters.dateTo = dateTo

    const allTasks = simulation.getTasks(filters)

    // Pagination
    const pageNum = Math.max(1, parseInt(page as string, 10) || 1)
    const limitNum = Math.min(100, Math.max(1, parseInt(limit as string, 10) || 20))
    const total = allTasks.length
    const totalPages = Math.ceil(total / limitNum)
    const startIndex = (pageNum - 1) * limitNum
    const paginatedTasks = allTasks.slice(startIndex, startIndex + limitNum)

    logger.info(`Fetched ${paginatedTasks.length} tasks (page ${pageNum}/${totalPages}, total ${total})`)
    res.json({
      success: true,
      message: 'Tasks retrieved successfully',
      data: paginatedTasks,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages,
      },
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to fetch tasks', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve tasks', 500))
  }
}

/**
 * GET /:id - Retrieve a single task by ID
 */
export const getTaskById = (req: Request, res: Response): void => {
  try {
    const { id } = req.params
    const task = simulation.getTask(id)

    if (!task) {
      logger.warn(`Task not found: ${id}`)
      res.status(404).json(errorResponse(`Task with id '${id}' not found`, 404))
      return
    }

    logger.info(`Fetched task: ${id}`)
    res.json(successResponse(task, 'Task retrieved successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to fetch task by id', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve task', 500))
  }
}

/**
 * POST / - Create a new task
 */
export const createTask = (req: Request, res: Response): void => {
  try {
    const { type, priority, pickupLocation, deliveryLocation, deadline, specialInstructions, assignedRobot } = req.body

    // Validate required fields
    const missingFields: string[] = []
    if (!type) missingFields.push('type')
    if (!priority) missingFields.push('priority')
    if (!pickupLocation) missingFields.push('pickupLocation')
    if (!deliveryLocation) missingFields.push('deliveryLocation')

    if (missingFields.length > 0) {
      res.status(400).json(
        errorResponse(`Missing required fields: ${missingFields.join(', ')}`, 400)
      )
      return
    }

    // Validate enum values
    if (!VALID_TYPES.includes(type)) {
      res.status(400).json(
        errorResponse(`Invalid task type '${type}'. Valid types: ${VALID_TYPES.join(', ')}`, 400)
      )
      return
    }
    if (!VALID_PRIORITIES.includes(priority)) {
      res.status(400).json(
        errorResponse(`Invalid priority '${priority}'. Valid priorities: ${VALID_PRIORITIES.join(', ')}`, 400)
      )
      return
    }

    // Validate pickup != delivery
    if (pickupLocation.trim().toLowerCase() === deliveryLocation.trim().toLowerCase()) {
      res.status(400).json(
        errorResponse('Pickup location and delivery location must be different', 400)
      )
      return
    }

    // Validate assigned robot exists if provided
    if (assignedRobot) {
      const robot = simulation.getRobot(assignedRobot)
      if (!robot) {
        res.status(400).json(
          errorResponse(`Assigned robot '${assignedRobot}' not found`, 400)
        )
        return
      }
    }

    const task = simulation.createTask({
      type,
      priority,
      pickupLocation: pickupLocation.trim(),
      deliveryLocation: deliveryLocation.trim(),
      deadline: deadline || null,
      specialInstructions: specialInstructions || '',
      assignedRobot: assignedRobot || null,
    })

    logger.info(`Task created: ${task.id} (${task.type}, ${task.priority})`)
    auditService.log({ action: 'task_created', category: 'task', details: `Task created: ${task.type} (${task.priority})`, resourceType: 'task', resourceId: task.id })
    res.status(201).json(successResponse(task, 'Task created successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to create task', { error: message })
    res.status(500).json(errorResponse('Failed to create task', 500))
  }
}

/**
 * POST /:id/cancel - Cancel a task
 */
export const cancelTask = (req: Request, res: Response): void => {
  try {
    const { id } = req.params

    const existing = simulation.getTask(id)
    if (!existing) {
      logger.warn(`Cancel failed - task not found: ${id}`)
      res.status(404).json(errorResponse(`Task with id '${id}' not found`, 404))
      return
    }

    if (existing.status === 'completed') {
      res.status(400).json(errorResponse('Cannot cancel a completed task', 400))
      return
    }

    if (existing.status === 'cancelled') {
      res.status(400).json(errorResponse('Task is already cancelled', 400))
      return
    }

    const cancelled = simulation.cancelTask(id)

    if (!cancelled) {
      res.status(400).json(errorResponse('Unable to cancel this task', 400))
      return
    }

    logger.info(`Task cancelled: ${id}`)
    res.json(successResponse(cancelled, 'Task cancelled successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to cancel task', { error: message })
    res.status(500).json(errorResponse('Failed to cancel task', 500))
  }
}

/**
 * GET /stats/summary - Get task statistics summary
 */
export const getTaskStats = (_req: Request, res: Response): void => {
  try {
    const allTasks = simulation.getTasks()

    const stats = {
      active: allTasks.filter(t => t.status === 'in_progress').length,
      pending: allTasks.filter(t => t.status === 'pending' || t.status === 'assigned').length,
      completed: allTasks.filter(t => t.status === 'completed').length,
      failed: allTasks.filter(t => t.status === 'failed').length,
      cancelled: allTasks.filter(t => t.status === 'cancelled').length,
      total: allTasks.length,
    }

    logger.info('Fetched task stats', { stats })
    res.json(successResponse(stats, 'Task statistics retrieved successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to fetch task stats', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve task statistics', 500))
  }
}

/**
 * POST /:id/assign - Assign a task to a specific robot
 */
export const assignTask = (req: Request, res: Response): void => {
  try {
    const { id } = req.params
    const { robotId } = req.body

    if (!robotId || typeof robotId !== 'string') {
      res.status(400).json(errorResponse('robotId is required', 400))
      return
    }

    const task = simulation.getTask(id)
    if (!task) {
      logger.warn(`Assign failed - task not found: ${id}`)
      res.status(404).json(errorResponse(`Task with id '${id}' not found`, 404))
      return
    }

    // Only allow assigning pending or assigned tasks
    if (task.status !== 'pending' && task.status !== 'assigned') {
      res.status(400).json(
        errorResponse(`Cannot assign a task with status '${task.status}'. Only pending or assigned tasks can be reassigned.`, 400)
      )
      return
    }

    const robot = simulation.getRobot(robotId)
    if (!robot) {
      res.status(404).json(errorResponse(`Robot with id '${robotId}' not found`, 404))
      return
    }

    // Check robot availability
    if (robot.status === 'error' || robot.status === 'offline') {
      res.status(400).json(
        errorResponse(`Robot '${robot.name}' is in '${robot.status}' state and cannot accept tasks`, 400)
      )
      return
    }

    // Assign the task to the robot
    task.status = 'assigned'
    task.assignedRobot = robot.id
    task.assignedRobotName = robot.name
    task.assignedAt = new Date().toISOString()

    // If robot has no current task, start immediately
    if (!robot.currentTask) {
      task.status = 'in_progress'
      task.startedAt = new Date().toISOString()
      simulation.updateRobot(robot.id, {
        status: 'active',
        currentTask: task.id,
        currentTaskName: `${task.type} Delivery`,
      })
    }

    logger.info(`Task ${id} assigned to robot ${robot.name} (${robotId})`)
    res.json(successResponse(task, `Task assigned to ${robot.name}`))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to assign task', { error: message })
    res.status(500).json(errorResponse('Failed to assign task', 500))
  }
}

/**
 * GET /:id/replay - Get task position replay data
 */
export const getTaskReplay = (req: Request, res: Response): void => {
  try {
    const { id } = req.params
    const replay = simulation.getTaskReplay(id)

    if (!replay) {
      logger.warn(`Task replay not found: ${id}`)
      res.status(404).json(errorResponse(`Task with id '${id}' not found`, 404))
      return
    }

    if (replay.positions.length === 0) {
      res.json(successResponse({
        task: replay.task,
        positions: [],
        message: 'No position data recorded for this task',
      }, 'Task replay data retrieved (empty)'))
      return
    }

    logger.info(`Fetched task replay: ${id} with ${replay.positions.length} positions`)
    res.json(successResponse(replay, 'Task replay data retrieved successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to fetch task replay', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve task replay data', 500))
  }
}

// ---------------------------------------------------------------------------
// Scheduled Tasks
// ---------------------------------------------------------------------------

/**
 * GET /scheduled - Retrieve all scheduled tasks
 */
export const getScheduledTasks = (_req: Request, res: Response): void => {
  try {
    const schedules = simulation.getScheduledTasks()
    logger.info(`Fetched ${schedules.length} scheduled tasks`)
    res.json(successResponse(schedules, 'Scheduled tasks retrieved successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to fetch scheduled tasks', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve scheduled tasks', 500))
  }
}

/**
 * POST /scheduled - Create a new scheduled task
 */
export const createScheduledTask = (req: Request, res: Response): void => {
  try {
    const { name, taskType, pickupLocation, deliveryLocation, priority, intervalTicks } = req.body

    const missingFields: string[] = []
    if (!name) missingFields.push('name')
    if (!taskType) missingFields.push('taskType')
    if (!pickupLocation) missingFields.push('pickupLocation')
    if (!deliveryLocation) missingFields.push('deliveryLocation')
    if (!priority) missingFields.push('priority')
    if (!intervalTicks) missingFields.push('intervalTicks')

    if (missingFields.length > 0) {
      res.status(400).json(
        errorResponse(`Missing required fields: ${missingFields.join(', ')}`, 400)
      )
      return
    }

    if (!VALID_TYPES.includes(taskType)) {
      res.status(400).json(
        errorResponse(`Invalid task type '${taskType}'. Valid types: ${VALID_TYPES.join(', ')}`, 400)
      )
      return
    }

    if (!VALID_PRIORITIES.includes(priority)) {
      res.status(400).json(
        errorResponse(`Invalid priority '${priority}'. Valid priorities: ${VALID_PRIORITIES.join(', ')}`, 400)
      )
      return
    }

    if (typeof intervalTicks !== 'number' || intervalTicks < 1) {
      res.status(400).json(errorResponse('intervalTicks must be a positive number', 400))
      return
    }

    const schedule = simulation.addScheduledTask({
      name: name.trim(),
      taskType,
      pickupLocation: pickupLocation.trim(),
      deliveryLocation: deliveryLocation.trim(),
      priority,
      intervalTicks,
    })

    logger.info(`Scheduled task created: ${schedule.id} (${schedule.name})`)
    res.status(201).json(successResponse(schedule, 'Scheduled task created successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to create scheduled task', { error: message })
    res.status(500).json(errorResponse('Failed to create scheduled task', 500))
  }
}

/**
 * DELETE /scheduled/:id - Delete a scheduled task
 */
export const deleteScheduledTask = (req: Request, res: Response): void => {
  try {
    const { id } = req.params
    const removed = simulation.removeScheduledTask(id)

    if (!removed) {
      res.status(404).json(errorResponse(`Scheduled task with id '${id}' not found`, 404))
      return
    }

    logger.info(`Scheduled task deleted: ${id}`)
    res.json(successResponse(null, 'Scheduled task deleted successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to delete scheduled task', { error: message })
    res.status(500).json(errorResponse('Failed to delete scheduled task', 500))
  }
}

/**
 * PATCH /scheduled/:id/toggle - Toggle a scheduled task enabled/disabled
 */
export const toggleScheduledTask = (req: Request, res: Response): void => {
  try {
    const { id } = req.params
    const toggled = simulation.toggleScheduledTask(id)

    if (!toggled) {
      res.status(404).json(errorResponse(`Scheduled task with id '${id}' not found`, 404))
      return
    }

    logger.info(`Scheduled task toggled: ${id}`)
    res.json(successResponse(null, 'Scheduled task toggled successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to toggle scheduled task', { error: message })
    res.status(500).json(errorResponse('Failed to toggle scheduled task', 500))
  }
}

// ---------------------------------------------------------------------------
// Task Comments
// ---------------------------------------------------------------------------

/**
 * GET /:id/comments - Get comments for a task
 */
export const getTaskComments = (req: Request, res: Response): void => {
  try {
    const { id } = req.params
    const task = simulation.getTask(id)

    if (!task) {
      res.status(404).json(errorResponse(`Task with id '${id}' not found`, 404))
      return
    }

    const comments = simulation.getTaskComments(id)
    logger.info(`Fetched ${comments.length} comments for task ${id}`)
    res.json(successResponse(comments, 'Task comments retrieved successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to fetch task comments', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve task comments', 500))
  }
}

/**
 * POST /:id/comments - Add a comment to a task
 */
export const addTaskComment = (req: Request, res: Response): void => {
  try {
    const { id } = req.params
    const { author, authorRole, content } = req.body

    const missingFields: string[] = []
    if (!author) missingFields.push('author')
    if (!authorRole) missingFields.push('authorRole')
    if (!content) missingFields.push('content')

    if (missingFields.length > 0) {
      res.status(400).json(
        errorResponse(`Missing required fields: ${missingFields.join(', ')}`, 400)
      )
      return
    }

    const comment = simulation.addTaskComment(id, {
      author: author.trim(),
      authorRole: authorRole.trim(),
      content: content.trim(),
    })

    if (!comment) {
      res.status(404).json(errorResponse(`Task with id '${id}' not found`, 404))
      return
    }

    logger.info(`Comment added to task ${id} by ${author}`)
    res.status(201).json(successResponse(comment, 'Comment added successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to add task comment', { error: message })
    res.status(500).json(errorResponse('Failed to add task comment', 500))
  }
}

/**
 * DELETE /:id/comments/:commentId - Delete a comment from a task
 */
export const deleteTaskComment = (req: Request, res: Response): void => {
  try {
    const { id, commentId } = req.params

    const task = simulation.getTask(id)
    if (!task) {
      res.status(404).json(errorResponse(`Task with id '${id}' not found`, 404))
      return
    }

    const deleted = simulation.deleteTaskComment(id, commentId)
    if (!deleted) {
      res.status(404).json(errorResponse(`Comment with id '${commentId}' not found`, 404))
      return
    }

    logger.info(`Comment ${commentId} deleted from task ${id}`)
    res.json(successResponse(null, 'Comment deleted successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to delete task comment', { error: message })
    res.status(500).json(errorResponse('Failed to delete task comment', 500))
  }
}

// ---------------------------------------------------------------------------
// AI Task Prioritization
// ---------------------------------------------------------------------------

/**
 * POST /prioritize - Prioritize tasks by urgency using AI
 */
export const prioritizeTasks = async (req: Request, res: Response): Promise<void> => {
  try {
    const { taskIds } = req.body

    // If specific IDs provided, use them; otherwise prioritize all pending/assigned tasks
    let tasksToRank = simulation.getTasks()
      .filter((t) => t.status === 'pending' || t.status === 'assigned' || t.status === 'in_progress')

    if (Array.isArray(taskIds) && taskIds.length > 0) {
      tasksToRank = tasksToRank.filter((t) => taskIds.includes(t.id))
    }

    if (tasksToRank.length === 0) {
      res.json(successResponse([], 'No tasks to prioritize'))
      return
    }

    const taskData = tasksToRank.map((t) => ({
      id: t.id,
      type: t.type,
      priority: t.priority,
      pickupLocation: t.pickupLocation,
      deliveryLocation: t.deliveryLocation,
      createdAt: t.createdAt,
    }))

    const ranked = await geminiAI.prioritizeTasks(taskData)

    logger.info(`Prioritized ${ranked.length} tasks`)
    res.json(successResponse(ranked, 'Tasks prioritized successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to prioritize tasks', { error: message })
    res.status(500).json(errorResponse('Failed to prioritize tasks', 500))
  }
}
