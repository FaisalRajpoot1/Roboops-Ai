import { createSlice, type PayloadAction } from '@reduxjs/toolkit'

export interface Task {
  id: string
  title?: string
  description?: string
  type?: string
  status: 'active' | 'pending' | 'assigned' | 'in_progress' | 'completed' | 'failed' | 'cancelled'
  assignedRobot: string | null
  assignedRobotName?: string | null
  priority: 'low' | 'medium' | 'high' | 'critical' | 'urgent'
  pickupLocation?: string
  deliveryLocation?: string
  createdAt: string
  updatedAt?: string
  completedAt: string | null
  progress: number
}

export type TaskTab = 'active' | 'pending' | 'assigned' | 'in_progress' | 'completed' | 'failed' | 'cancelled'

interface TaskFilters {
  priority: string | null
  robot: string | null
  search: string
}

interface TasksState {
  tasks: Task[]
  activeTab: TaskTab
  filters: TaskFilters
}

const initialState: TasksState = {
  tasks: [],
  activeTab: 'active',
  filters: {
    priority: null,
    robot: null,
    search: '',
  },
}

const tasksSlice = createSlice({
  name: 'tasks',
  initialState,
  reducers: {
    setTasks(state, action: PayloadAction<Task[]>) {
      state.tasks = action.payload
    },
    addTask(state, action: PayloadAction<Task>) {
      state.tasks.push(action.payload)
    },
    updateTask(state, action: PayloadAction<Partial<Task> & { id: string }>) {
      const index = state.tasks.findIndex((t) => t.id === action.payload.id)
      if (index !== -1) {
        state.tasks[index] = {
          ...state.tasks[index],
          ...action.payload,
          updatedAt: new Date().toISOString(),
        }
      }
    },
    removeTask(state, action: PayloadAction<string>) {
      state.tasks = state.tasks.filter((t) => t.id !== action.payload)
    },
    setActiveTab(state, action: PayloadAction<TaskTab>) {
      state.activeTab = action.payload
    },
    setFilters(state, action: PayloadAction<Partial<TaskFilters>>) {
      state.filters = { ...state.filters, ...action.payload }
    },
  },
})

export const { setTasks, addTask, updateTask, removeTask, setActiveTab, setFilters } =
  tasksSlice.actions
export default tasksSlice.reducer
