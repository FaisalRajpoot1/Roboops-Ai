import { createSlice, type PayloadAction } from '@reduxjs/toolkit'

export interface RobotPosition {
  x: number
  y: number
  z: number
}

export interface Robot {
  id: string
  name: string
  status: 'active' | 'idle' | 'charging' | 'error' | 'offline'
  battery: number
  position: RobotPosition
  currentTask: string | null
  currentTaskName?: string | null
  speed: number
  location?: string
  lastSeen: string
  successRate?: number
  totalTasksCompleted?: number
  maintenanceRequired?: boolean
  floor?: number
}

interface RobotsState {
  robots: Robot[]
}

const initialState: RobotsState = {
  robots: [],
}

const robotsSlice = createSlice({
  name: 'robots',
  initialState,
  reducers: {
    setRobots(state, action: PayloadAction<Robot[]>) {
      state.robots = action.payload
    },
    updateRobot(state, action: PayloadAction<Partial<Robot> & { id: string }>) {
      const index = state.robots.findIndex((r) => r.id === action.payload.id)
      if (index !== -1) {
        state.robots[index] = { ...state.robots[index], ...action.payload }
      }
    },
    updateRobotPosition(
      state,
      action: PayloadAction<{ id: string; position: RobotPosition }>
    ) {
      const robot = state.robots.find((r) => r.id === action.payload.id)
      if (robot) {
        robot.position = action.payload.position
        robot.lastSeen = new Date().toISOString()
      }
    },
    updateRobotBattery(
      state,
      action: PayloadAction<{ id: string; battery: number }>
    ) {
      const robot = state.robots.find((r) => r.id === action.payload.id)
      if (robot) {
        robot.battery = action.payload.battery
        robot.lastSeen = new Date().toISOString()
      }
    },
  },
})

export const { setRobots, updateRobot, updateRobotPosition, updateRobotBattery } =
  robotsSlice.actions
export default robotsSlice.reducer
