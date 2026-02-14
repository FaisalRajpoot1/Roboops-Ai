import { Router } from 'express'
import {
  getAllTasks,
  getTaskById,
  createTask,
  cancelTask,
  assignTask,
  getTaskStats,
  getTaskReplay,
  getScheduledTasks,
  createScheduledTask,
  deleteScheduledTask,
  toggleScheduledTask,
  prioritizeTasks,
  getTaskComments,
  addTaskComment,
  deleteTaskComment,
} from '../controllers/tasks.controller'

const router = Router()

// GET    /              → list all tasks (with filters & pagination)
router.get('/', getAllTasks)

// GET    /stats/summary → task statistics (MUST be before /:id to avoid matching "stats" as an id)
router.get('/stats/summary', getTaskStats)

// AI Task Prioritization (MUST be before /:id to avoid matching "prioritize" as an id)
router.post('/prioritize', prioritizeTasks)

// Scheduled tasks (MUST be before /:id to avoid matching "scheduled" as an id)
router.get('/scheduled', getScheduledTasks)
router.post('/scheduled', createScheduledTask)
router.delete('/scheduled/:id', deleteScheduledTask)
router.patch('/scheduled/:id/toggle', toggleScheduledTask)

// Task comments (MUST be before /:id to avoid matching "comments" as an id)
router.get('/:id/comments', getTaskComments)
router.post('/:id/comments', addTaskComment)
router.delete('/:id/comments/:commentId', deleteTaskComment)

// GET    /:id/replay    → get task position replay data (MUST be before /:id)
router.get('/:id/replay', getTaskReplay)

// GET    /:id           → get single task by id
router.get('/:id', getTaskById)

// POST   /              → create a new task
router.post('/', createTask)

// POST   /:id/assign    → assign a task to a specific robot
router.post('/:id/assign', assignTask)

// POST   /:id/cancel    → cancel a task
router.post('/:id/cancel', cancelTask)

export default router
