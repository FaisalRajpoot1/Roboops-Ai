export type TaskStatus = 'pending' | 'assigned' | 'in_progress' | 'completed' | 'failed' | 'cancelled'

export type TaskType = 'medication' | 'lab_sample' | 'supplies' | 'equipment'

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent'

export interface Task {
  id: string
  type: TaskType
  status: TaskStatus
  priority: TaskPriority
  pickupLocation: string
  deliveryLocation: string
  assignedRobot: string | null
  assignedRobotName: string | null
  progress: number
  estimatedTime: number | null
  actualTime: number | null
  deadline: string | null
  specialInstructions: string
  failureReason: string | null
  createdAt: string
  assignedAt: string | null
  startedAt: string | null
  completedAt: string | null
  createdBy: string
}

export interface CreateTaskPayload {
  type: TaskType
  priority: TaskPriority
  pickupLocation: string
  deliveryLocation: string
  assignedRobot?: string | null
  deadline?: string | null
  specialInstructions?: string
}

export interface TaskFilter {
  status?: TaskStatus
  priority?: TaskPriority
  robotId?: string
  search?: string
  dateFrom?: string
  dateTo?: string
}

export type TaskTab = 'active' | 'pending' | 'completed' | 'failed'
