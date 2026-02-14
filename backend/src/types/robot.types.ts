export interface Position {
  x: number
  y: number
  z: number
}

export type RobotStatus = 'active' | 'idle' | 'charging' | 'error' | 'offline'

export interface SensorData {
  lidar: {
    ranges: number[]
    angleMin: number
    angleMax: number
  }
  battery: {
    level: number
    voltage: number
    isCharging: boolean
    estimatedRuntime: number
  }
  odometry: {
    position: Position
    orientation: { x: number; y: number; z: number; w: number }
    linearVelocity: number
    angularVelocity: number
  }
  camera: {
    imageUrl: string | null
    lastCapture: string | null
  }
}

export interface Robot {
  id: string
  name: string
  status: RobotStatus
  battery: number
  position: Position
  currentTask: string | null
  currentTaskName: string | null
  speed: number
  location: string
  lastSeen: string
  sensorData: SensorData | null
  successRate: number
  totalTasksCompleted: number
  maintenanceRequired: boolean
  chargeCycles: number
}

export interface RobotUpdate {
  id: string
  status?: RobotStatus
  battery?: number
  position?: Position
  speed?: number
  location?: string
  currentTask?: string | null
  currentTaskName?: string | null
}
