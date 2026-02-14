import { v4 as uuidv4 } from 'uuid'
import type { Robot, Position, SensorData } from '../types/robot.types'
import type { Task, TaskStatus, TaskType, TaskPriority, CreateTaskPayload } from '../types/task.types'
import type { Alert, AlertSeverity } from '../types/api.types'
import type { LogEntry, KPIData, ChartData, SimulationCallback } from '../types/simulation.types'
import { WS_EVENTS } from '../websocket/events'
import { logger } from '../config/logger'
import {
  HOSPITAL_MAP,
  getDistance,
  getLocationPosition,
  getLocationName,
  getAllDeliveryLocations,
  pickRandom,
  nearestChargingStation,
} from './hospital.data'
import { geminiDecision } from './geminiDecision.service'
import { geminiAI } from './geminiAI.service'
import type { CoordinationDecision } from './geminiAI.service'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const TICK_INTERVAL_MS = 2000
const BATTERY_DRAIN_PER_TICK = 0.03
const BATTERY_CHARGE_PER_TICK = 0.17
const BATTERY_FULL_THRESHOLD = 95
const BATTERY_LOW_THRESHOLD = 15
const TASK_PROGRESS_MIN = 1
const TASK_PROGRESS_MAX = 3
const RANDOM_WARNING_CHANCE = 0.02
const RANDOM_FAILURE_CHANCE = 0.005
const AUTO_TASK_INTERVAL_TICKS = 10
const POSITION_STEP = 0.6 // max map-units per axis per tick
const ESCALATION_PENDING_TICKS = 5
const ESCALATION_STALL_TICKS = 15
const MAX_CONCURRENT_CHARGING = 2

const TASK_TYPES: TaskType[] = ['medication', 'lab_sample', 'supplies', 'equipment']
const TASK_PRIORITIES: TaskPriority[] = ['low', 'medium', 'high', 'urgent']

const TASK_TYPE_LABELS: Record<TaskType, string> = {
  medication: 'Medication Delivery',
  lab_sample: 'Lab Sample Transport',
  supplies: 'Supply Delivery',
  equipment: 'Equipment Transfer',
}

const WARNING_MESSAGES = [
  'Obstacle detected on path - rerouting',
  'Path recalculation triggered due to obstruction',
  'Pedestrian detected - slowing down',
  'Narrow passage ahead - adjusting speed',
  'Floor surface change detected - recalibrating wheels',
  'Wi-Fi signal weak in current zone',
  'Elevator call timeout - retrying',
  'Door sensor triggered - waiting for clearance',
  'Unexpected object in corridor - scanning',
  'Temperature sensor reading above normal',
]

const FAILURE_MESSAGES = [
  'Motor controller fault - robot immobilized',
  'Navigation system error - unable to localize',
  'Critical sensor malfunction - lidar offline',
  'Wheel encoder failure - stopping for safety',
  'Communication link lost with base station',
  'Emergency stop triggered by safety system',
]

const LOG_INFO_TEMPLATES = [
  'Route optimized - saved {time}s on delivery path',
  'Battery level nominal at {battery}%',
  'Task checkpoint reached at {location}',
  'Successfully navigated through {location}',
  'Sensor calibration completed successfully',
  'Speed adjusted to {speed} m/s for corridor traversal',
  'Payload secured and verified',
  'Elevator transit completed successfully',
  'Door access granted at {location}',
  'Handoff point reached - awaiting confirmation',
]

// ---------------------------------------------------------------------------
// Utility helpers
// ---------------------------------------------------------------------------

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val))
}

function round2(val: number): number {
  return Math.round(val * 100) / 100
}

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min)
}

function randomInt(min: number, max: number): number {
  return Math.floor(randomBetween(min, max + 1))
}

function isoNow(): string {
  return new Date().toISOString()
}

function isoMinutesAgo(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString()
}

function generateId(prefix: string): string {
  return `${prefix}-${uuidv4().slice(0, 8)}`
}

function buildSensorData(robot: Robot): SensorData {
  const lidarRanges: number[] = []
  for (let i = 0; i < 360; i += 10) {
    lidarRanges.push(round2(randomBetween(0.3, 8.0)))
  }
  return {
    lidar: {
      ranges: lidarRanges,
      angleMin: -3.14159,
      angleMax: 3.14159,
    },
    battery: {
      level: robot.battery,
      voltage: round2(22 + (robot.battery / 100) * 3.2),
      isCharging: robot.status === 'charging',
      estimatedRuntime: Math.round(
        (robot.battery / BATTERY_DRAIN_PER_TICK) * (TICK_INTERVAL_MS / 60_000)
      ),
    },
    odometry: {
      position: { ...robot.position },
      orientation: {
        x: 0,
        y: 0,
        z: round2(Math.random()),
        w: round2(Math.random()),
      },
      linearVelocity: robot.speed,
      angularVelocity: round2(randomBetween(-0.1, 0.1)),
    },
    camera: {
      imageUrl: null,
      lastCapture: robot.status === 'active' ? isoNow() : null,
    },
  }
}

// ---------------------------------------------------------------------------
// Filter interfaces (backward compatible with existing controllers)
// ---------------------------------------------------------------------------

interface TaskFilters {
  status?: string
  type?: string
  priority?: string
  robotId?: string
  search?: string
  dateFrom?: string
  dateTo?: string
  limit?: number
  offset?: number
}

interface AlertFilters {
  severity?: string
  robotId?: string
  acknowledged?: boolean
  search?: string
  limit?: number
  offset?: number
}

interface LogFilters {
  level?: string
  robotId?: string
  taskId?: string
  source?: string
  search?: string
  dateFrom?: string
  dateTo?: string
  limit?: number
  offset?: number
}

// ---------------------------------------------------------------------------
// Simulation Service — Singleton
// ---------------------------------------------------------------------------

class SimulationService {
  private static instance: SimulationService | null = null

  // Core state
  private robots: Map<string, Robot> = new Map()
  private tasks: Map<string, Task> = new Map()
  private alerts: Alert[] = []
  private logs: LogEntry[] = []

  // Simulation control
  private tickCount = 0
  private isRunning = false
  private isPaused = false
  private speedMultiplier = 1
  private startedAt: string = isoNow()
  private intervalHandle: ReturnType<typeof setInterval> | null = null

  // Snapshot of initial robot state for reset
  private initialRobotDefs: Array<Omit<Robot, 'lastSeen' | 'sensorData' | 'maintenanceRequired' | 'chargeCycles'>> = []

  // Movement targets — the position each active robot is moving toward
  private taskDestinations: Map<string, Position> = new Map()

  // External listeners (e.g. WebSocket broadcaster)
  private callbacks: SimulationCallback[] = []

  // Quick robot-name lookup
  private robotNames: Map<string, string> = new Map()

  // Path recording for task replay
  private taskPositionHistory: Map<string, { timestamp: string; position: Position; battery: number; speed: number }[]> = new Map()

  // Collision tracking
  private collisionCooldowns: Map<string, number> = new Map()

  // Escalation tracking
  private taskPendingSince: Map<string, number> = new Map()
  private taskLastProgress: Map<string, number> = new Map()
  private taskStallTicks: Map<string, number> = new Map()

  // Floor tracking
  private robotFloors: Map<string, number> = new Map()
  private floorTransitions: Map<string, { targetFloor: number; ticksRemaining: number }> = new Map()

  // Emergency mode state
  private emergencyMode = false
  private emergencyActivatedAt: string | null = null
  private pausedTaskIds: Set<string> = new Set()

  // Anomaly detection state
  private detectedAnomalies: Array<{
    id: string
    type: 'slow_robot' | 'battery_drain' | 'repeated_failures' | 'idle_with_pending'
    severity: 'info' | 'warning' | 'critical'
    title: string
    description: string
    robotId: string | null
    detectedAt: string
    confidence: number
  }> = []
  private batteryHistory: Map<string, number[]> = new Map()
  private taskTickCounters: Map<string, number> = new Map()

  // Smart Charging Optimizer state
  private chargingQueue: string[] = []

  // SLA Monitoring state
  private slaThresholds: Record<string, number> = { urgent: 3, high: 5, medium: 10, low: 15 }
  private slaTrend: number[] = []
  private slaBreaches: Array<{
    taskId: string
    taskType: string
    priority: string
    expectedTime: number
    actualTime: number
    robotName: string
    breachedAt: string
  }> = []

  // Scheduled/Recurring tasks
  private scheduledTasks: Array<{
    id: string
    name: string
    taskType: TaskType
    pickupLocation: string
    deliveryLocation: string
    priority: TaskPriority
    intervalTicks: number
    nextRunTick: number
    enabled: boolean
    createdAt: string
  }> = []

  // Maintenance records per robot
  private maintenanceRecords: Map<string, {
    lastServiceTick: number
    serviceDueEveryTicks: number
    lastServiceDate: string
    nextServiceDate: string
    history: Array<{ date: string; type: string; notes: string }>
  }> = new Map()

  // Task comments / threads
  private taskComments: Map<string, Array<{
    id: string
    taskId: string
    author: string
    authorRole: string
    content: string
    createdAt: string
  }>> = new Map()

  // Inter-robot messaging
  private robotMessageBuffer: Array<{
    id: string
    fromRobotId: string
    fromRobotName: string
    toRobotId: string
    toRobotName: string
    message: string
    type: 'corridor_clear' | 'path_blocked' | 'assistance_request' | 'task_handoff' | 'status_update' | 'warning'
    timestamp: string
  }> = []

  // Geofencing / Restricted Zones
  private restrictedZones: Array<{
    id: string
    name: string
    floor: number
    x: number
    y: number
    radius: number
    reason: string
    activeHours?: string
    enabled: boolean
  }> = []

  private geofenceViolations: Array<{
    robotId: string
    robotName: string
    zoneId: string
    zoneName: string
    timestamp: string
  }> = []

  // Speed Limit Zones
  private speedZones: Array<{
    id: string
    name: string
    floor: number
    x: number
    y: number
    radius: number
    maxSpeed: number
    reason: string
  }> = []

  // Incident Reports
  private incidentReports: Array<{
    id: string
    type: 'collision' | 'task_failure' | 'sla_breach' | 'geofence_violation' | 'robot_error' | 'battery_critical'
    severity: 'low' | 'medium' | 'high' | 'critical'
    title: string
    summary: string
    timeline: Array<{ time: string; event: string }>
    rootCause: string
    affectedRobots: string[]
    affectedTasks: string[]
    correctiveActions: string[]
    generatedAt: string
    status: 'open' | 'reviewing' | 'closed'
  }> = []

  // -----------------------------------------------------------------
  // Singleton access
  // -----------------------------------------------------------------

  static getInstance(): SimulationService {
    if (!SimulationService.instance) {
      SimulationService.instance = new SimulationService()
    }
    return SimulationService.instance
  }

  private constructor() {
    this.initializeRobots()
    this.seedTasks()
    this.seedAlerts()
    this.seedLogs()
    this.initScheduledTasks()
    this.initRestrictedZones()
    this.initSpeedZones()
    this.initMaintenanceRecords()
    logger.info('SimulationService initialized with seeded data')
  }

  // -----------------------------------------------------------------
  // Initialization helpers
  // -----------------------------------------------------------------

  private initializeRobots(): void {
    const defs: Omit<
      Robot,
      'lastSeen' | 'sensorData' | 'maintenanceRequired' | 'chargeCycles'
    >[] = [
      {
        id: 'bot-01',
        name: 'Atlas',
        status: 'active',
        battery: 87,
        position: { x: 12, y: 8, z: 0 },
        location: 'Corridor A',
        speed: 0.4,
        currentTask: 'task-001',
        currentTaskName: 'Medication Delivery',
        successRate: 98.2,
        totalTasksCompleted: 234,
      },
      {
        id: 'bot-02',
        name: 'Nova',
        status: 'idle',
        battery: 64,
        position: { x: 25, y: 15, z: 0 },
        location: 'Nurse Station',
        speed: 0,
        currentTask: null,
        currentTaskName: null,
        successRate: 96.5,
        totalTasksCompleted: 198,
      },
      {
        id: 'bot-03',
        name: 'Titan',
        status: 'charging',
        battery: 23,
        position: { x: 5, y: 3, z: 0 },
        location: 'Charging Station 1',
        speed: 0,
        currentTask: null,
        currentTaskName: null,
        successRate: 97.8,
        totalTasksCompleted: 215,
      },
    ]

    // Store initial definitions for reset (deep copy position objects)
    this.initialRobotDefs = defs.map((d) => ({ ...d, position: { ...d.position } }))

    for (const def of defs) {
      const robot: Robot = {
        ...def,
        lastSeen: isoNow(),
        sensorData: null,
        maintenanceRequired: false,
        chargeCycles: randomInt(40, 120),
      }
      robot.sensorData = buildSensorData(robot)
      this.robots.set(robot.id, robot)
      this.robotNames.set(robot.id, robot.name)
      this.robotFloors.set(robot.id, 1)
    }
  }

  // -----------------------------------------------------------------
  // Seed tasks (5 active, 3 pending, 20 completed, 2 failed)
  // -----------------------------------------------------------------

  private seedTasks(): void {
    const locations = getAllDeliveryLocations()

    // 5 active / in-progress tasks
    const activeDefs: Partial<Task>[] = [
      {
        id: 'task-001',
        type: 'medication',
        status: 'in_progress',
        priority: 'high',
        pickupLocation: 'Pharmacy',
        deliveryLocation: 'Room 105',
        assignedRobot: 'bot-01',
        assignedRobotName: 'Atlas',
        progress: 42,
        estimatedTime: 180,
        createdAt: isoMinutesAgo(8),
        assignedAt: isoMinutesAgo(7),
        startedAt: isoMinutesAgo(6),
        specialInstructions: 'Handle with care - temperature sensitive medication',
        createdBy: 'Dr. Sarah Chen',
      },
      {
        id: 'task-002',
        type: 'lab_sample',
        status: 'in_progress',
        priority: 'urgent',
        pickupLocation: 'Room 103',
        deliveryLocation: 'Laboratory',
        assignedRobot: 'bot-01',
        assignedRobotName: 'Atlas',
        progress: 15,
        estimatedTime: 240,
        createdAt: isoMinutesAgo(5),
        assignedAt: isoMinutesAgo(4),
        startedAt: isoMinutesAgo(3),
        specialInstructions: 'Urgent blood sample - time critical',
        createdBy: 'Nurse Jackson',
      },
      {
        id: 'task-003',
        type: 'supplies',
        status: 'assigned',
        priority: 'medium',
        pickupLocation: 'Supply Storage',
        deliveryLocation: 'Room 108',
        assignedRobot: 'bot-02',
        assignedRobotName: 'Nova',
        progress: 0,
        estimatedTime: 200,
        createdAt: isoMinutesAgo(3),
        assignedAt: isoMinutesAgo(2),
        startedAt: null,
        specialInstructions: 'Sterile supplies - do not open packaging',
        createdBy: 'System',
      },
      {
        id: 'task-004',
        type: 'equipment',
        status: 'in_progress',
        priority: 'medium',
        pickupLocation: 'Radiology',
        deliveryLocation: 'Emergency Ward',
        assignedRobot: 'bot-02',
        assignedRobotName: 'Nova',
        progress: 67,
        estimatedTime: 300,
        createdAt: isoMinutesAgo(15),
        assignedAt: isoMinutesAgo(14),
        startedAt: isoMinutesAgo(13),
        specialInstructions: 'Portable X-ray unit - fragile equipment',
        createdBy: 'Dr. Martinez',
      },
      {
        id: 'task-005',
        type: 'medication',
        status: 'in_progress',
        priority: 'high',
        pickupLocation: 'Pharmacy',
        deliveryLocation: 'Room 101',
        assignedRobot: 'bot-01',
        assignedRobotName: 'Atlas',
        progress: 88,
        estimatedTime: 150,
        createdAt: isoMinutesAgo(20),
        assignedAt: isoMinutesAgo(19),
        startedAt: isoMinutesAgo(18),
        specialInstructions: '',
        createdBy: 'Nurse Williams',
      },
    ]

    for (const def of activeDefs) {
      const task = this.buildTask(def)
      this.tasks.set(task.id, task)
      if (task.status === 'in_progress' && task.assignedRobot) {
        this.taskDestinations.set(
          task.assignedRobot,
          getLocationPosition(task.deliveryLocation)
        )
      }
    }

    // 3 pending tasks
    const pendingDefs: Partial<Task>[] = [
      {
        id: 'task-006',
        type: 'medication',
        status: 'pending',
        priority: 'medium',
        pickupLocation: 'Pharmacy',
        deliveryLocation: 'Room 107',
        createdAt: isoMinutesAgo(2),
        specialInstructions: 'Evening medication round',
        createdBy: 'System',
      },
      {
        id: 'task-007',
        type: 'lab_sample',
        status: 'pending',
        priority: 'high',
        pickupLocation: 'Room 110',
        deliveryLocation: 'Laboratory',
        createdAt: isoMinutesAgo(1),
        specialInstructions: 'Urine sample collection',
        createdBy: 'Nurse Davis',
      },
      {
        id: 'task-008',
        type: 'supplies',
        status: 'pending',
        priority: 'low',
        pickupLocation: 'Supply Storage',
        deliveryLocation: 'Room 106',
        createdAt: isoMinutesAgo(1),
        specialInstructions: 'Bed linens replacement',
        createdBy: 'Housekeeping',
      },
    ]
    for (const def of pendingDefs) {
      this.tasks.set(def.id!, this.buildTask(def))
    }

    // 20 completed tasks (last 24 hours)
    for (let i = 0; i < 20; i++) {
      const minutesAgo = randomInt(30, 1440)
      const durationMinutes = randomInt(2, 8)
      const robotId = pickRandom(['bot-01', 'bot-02', 'bot-03'])
      const pickup = pickRandom(locations)
      let delivery = pickRandom(locations)
      while (delivery === pickup) delivery = pickRandom(locations)

      const task = this.buildTask({
        id: generateId('task'),
        type: pickRandom(TASK_TYPES),
        status: 'completed',
        priority: pickRandom(TASK_PRIORITIES),
        pickupLocation: pickup,
        deliveryLocation: delivery,
        assignedRobot: robotId,
        assignedRobotName: this.robotNames.get(robotId) || robotId,
        progress: 100,
        estimatedTime: durationMinutes * 60,
        actualTime: Math.round(durationMinutes * 60 * randomBetween(0.8, 1.2)),
        createdAt: isoMinutesAgo(minutesAgo + durationMinutes + 2),
        assignedAt: isoMinutesAgo(minutesAgo + durationMinutes + 1),
        startedAt: isoMinutesAgo(minutesAgo + durationMinutes),
        completedAt: isoMinutesAgo(minutesAgo),
        specialInstructions: '',
        createdBy: pickRandom([
          'System',
          'Dr. Sarah Chen',
          'Nurse Jackson',
          'Dr. Martinez',
          'Nurse Williams',
        ]),
      })
      this.tasks.set(task.id, task)
    }

    // 2 failed tasks
    const failReasons = [
      'Robot battery critically low during delivery',
      'Navigation failure - unable to reach destination',
    ]
    for (let i = 0; i < 2; i++) {
      const minutesAgo = randomInt(60, 600)
      const robotId = pickRandom(['bot-01', 'bot-02', 'bot-03'])
      const task = this.buildTask({
        id: generateId('task'),
        type: pickRandom(TASK_TYPES),
        status: 'failed',
        priority: pickRandom(['medium', 'high'] as TaskPriority[]),
        pickupLocation: pickRandom(locations),
        deliveryLocation: pickRandom(locations),
        assignedRobot: robotId,
        assignedRobotName: this.robotNames.get(robotId) || robotId,
        progress: randomInt(10, 70),
        estimatedTime: randomInt(120, 360),
        actualTime: null,
        failureReason: failReasons[i],
        createdAt: isoMinutesAgo(minutesAgo + 5),
        assignedAt: isoMinutesAgo(minutesAgo + 4),
        startedAt: isoMinutesAgo(minutesAgo + 3),
        completedAt: isoMinutesAgo(minutesAgo),
        specialInstructions: '',
        createdBy: 'System',
      })
      this.tasks.set(task.id, task)
    }
  }

  // -----------------------------------------------------------------
  // Seed 15 alerts
  // -----------------------------------------------------------------

  private seedAlerts(): void {
    const defs: Partial<Alert>[] = [
      {
        severity: 'critical',
        message: 'Bot-03 battery critically low (12%) - forced charging',
        robotId: 'bot-03',
        robotName: 'Titan',
        source: 'battery-monitor',
        details:
          'Battery dropped below 15% threshold. Current task was reassigned.',
      },
      {
        severity: 'critical',
        message: 'Navigation failure on floor 2 - Bot-01 rerouted',
        robotId: 'bot-01',
        robotName: 'Atlas',
        source: 'nav-system',
        details: 'LIDAR returned invalid readings. Fallback path computed.',
      },
      {
        severity: 'warning',
        message: 'Obstacle detected in Corridor A - Bot-01 slowed',
        robotId: 'bot-01',
        robotName: 'Atlas',
        source: 'obstacle-detection',
        details:
          'Unidentified object at position (15, 14). Reduced speed to 0.2 m/s.',
      },
      {
        severity: 'warning',
        message: 'Elevator timeout at Floor 2 - Bot-02 waiting',
        robotId: 'bot-02',
        robotName: 'Nova',
        source: 'elevator-control',
        details: 'Elevator door did not open within 30s timeout.',
      },
      {
        severity: 'warning',
        message: 'Wi-Fi signal degraded near Room 108',
        robotId: null,
        robotName: null,
        source: 'network-monitor',
        details:
          'Signal strength dropped to -78 dBm. May affect real-time telemetry.',
      },
      {
        severity: 'info',
        message: 'Bot-02 completed task: Lab Sample Transport',
        robotId: 'bot-02',
        robotName: 'Nova',
        source: 'task-manager',
        details: 'Delivery to Laboratory completed in 4m 23s.',
      },
      {
        severity: 'info',
        message: 'Bot-01 reached waypoint at Pharmacy',
        robotId: 'bot-01',
        robotName: 'Atlas',
        source: 'nav-system',
        details: 'Pickup location reached. Awaiting payload confirmation.',
      },
      {
        severity: 'info',
        message: 'Scheduled maintenance reminder for Bot-03',
        robotId: 'bot-03',
        robotName: 'Titan',
        source: 'maintenance-scheduler',
        details: 'Wheel alignment check due in 48 hours.',
      },
      {
        severity: 'warning',
        message: 'High traffic detected in Corridor B',
        robotId: null,
        robotName: null,
        source: 'traffic-monitor',
        details:
          '5 pedestrians detected. Robots will reduce speed automatically.',
      },
      {
        severity: 'info',
        message: 'Bot-03 charging cycle initiated',
        robotId: 'bot-03',
        robotName: 'Titan',
        source: 'battery-monitor',
        details:
          'Connected to Charging Station 1. Estimated full charge: 45 min.',
      },
      {
        severity: 'warning',
        message: 'Door sensor malfunction at Room 104',
        robotId: null,
        robotName: null,
        source: 'facility-sensors',
        details:
          'Door open/close sensor not responding. Manual override required.',
      },
      {
        severity: 'info',
        message: 'System health check passed - all subsystems nominal',
        robotId: null,
        robotName: null,
        source: 'system-monitor',
        details:
          'CPU: 23%, Memory: 45%, Disk: 62%. All within normal parameters.',
      },
      {
        severity: 'critical',
        message: 'Emergency stop activated - Bot-02 halted',
        robotId: 'bot-02',
        robotName: 'Nova',
        source: 'safety-system',
        details:
          'Physical e-stop button pressed by staff. Manual restart required.',
      },
      {
        severity: 'info',
        message: 'Fleet utilization at 67% for current shift',
        robotId: null,
        robotName: null,
        source: 'fleet-analytics',
        details: 'Active: 1, Idle: 1, Charging: 1. Target utilization: 75%.',
      },
      {
        severity: 'warning',
        message: 'Task queue building up - 3 pending tasks',
        robotId: null,
        robotName: null,
        source: 'task-manager',
        details: 'Consider bringing additional robots online.',
      },
    ]

    for (let i = 0; i < defs.length; i++) {
      const d = defs[i]
      this.alerts.push({
        id: generateId('alert'),
        severity: d.severity!,
        message: d.message!,
        robotId: d.robotId ?? null,
        robotName: d.robotName ?? null,
        taskId: d.taskId ?? null,
        source: d.source || 'system',
        acknowledged: i > 5,
        timestamp: isoMinutesAgo(randomInt(5, 120)),
        details: d.details ?? null,
      })
    }

    this.alerts.sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    )
  }

  // -----------------------------------------------------------------
  // Seed 50 log entries
  // -----------------------------------------------------------------

  private seedLogs(): void {
    const levels: LogEntry['level'][] = [
      'INFO',
      'INFO',
      'INFO',
      'WARN',
      'DEBUG',
      'INFO',
      'INFO',
      'ERROR',
    ]
    const sources = [
      'nav-system',
      'task-manager',
      'battery-monitor',
      'obstacle-detection',
      'fleet-manager',
      'sensor-fusion',
      'path-planner',
    ]
    const robotIds: (string | null)[] = ['bot-01', 'bot-02', 'bot-03', null]

    for (let i = 0; i < 50; i++) {
      const minutesAgo = randomInt(1, 120)
      const level = pickRandom(levels)
      const robotId = pickRandom(robotIds)
      let message: string

      if (level === 'ERROR') {
        message = pickRandom([
          'Failed to acquire LIDAR lock - retrying',
          'Task timeout exceeded maximum threshold',
          'Sensor fusion divergence detected',
          'Path planning failed - no viable route found',
        ])
      } else if (level === 'WARN') {
        message = pickRandom(WARNING_MESSAGES)
      } else {
        message = pickRandom(LOG_INFO_TEMPLATES)
          .replace('{time}', String(randomInt(5, 30)))
          .replace('{battery}', String(randomInt(20, 95)))
          .replace(
            '{location}',
            pickRandom([
              'Corridor A',
              'Pharmacy',
              'Room 105',
              'Nurse Station',
            ])
          )
          .replace('{speed}', String(round2(randomBetween(0.2, 0.6))))
      }

      this.logs.push({
        id: generateId('log'),
        timestamp: isoMinutesAgo(minutesAgo),
        level,
        source: pickRandom(sources),
        robotId,
        taskId:
          Math.random() > 0.5
            ? pickRandom([
                'task-001',
                'task-002',
                'task-003',
                'task-004',
                'task-005',
              ])
            : null,
        message,
        metadata:
          level === 'ERROR'
            ? { stackTrace: 'at SimulationService.tick()' }
            : undefined,
      })
    }

    this.logs.sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    )
  }

  // -----------------------------------------------------------------
  // Task builder
  // -----------------------------------------------------------------

  private buildTask(partial: Partial<Task>): Task {
    return {
      id: partial.id || generateId('task'),
      type: partial.type || 'supplies',
      status: partial.status || 'pending',
      priority: partial.priority || 'medium',
      pickupLocation: partial.pickupLocation || 'Supply Storage',
      deliveryLocation: partial.deliveryLocation || 'Room 101',
      assignedRobot: partial.assignedRobot || null,
      assignedRobotName: partial.assignedRobotName || null,
      progress: partial.progress ?? 0,
      estimatedTime: partial.estimatedTime ?? null,
      actualTime: partial.actualTime ?? null,
      deadline: partial.deadline || null,
      specialInstructions: partial.specialInstructions || '',
      failureReason: partial.failureReason || null,
      createdAt: partial.createdAt || isoNow(),
      assignedAt: partial.assignedAt || null,
      startedAt: partial.startedAt || null,
      completedAt: partial.completedAt || null,
      createdBy: partial.createdBy || 'System',
    }
  }

  // =================================================================
  //  SIMULATION LIFECYCLE
  // =================================================================

  start(): void {
    if (this.isRunning) {
      logger.warn('Simulation is already running')
      return
    }

    this.isRunning = true
    this.startedAt = isoNow()
    this.tickCount = 0

    this.intervalHandle = setInterval(() => {
      this.tick()
    }, TICK_INTERVAL_MS)

    logger.info(`Simulation started - tick interval ${TICK_INTERVAL_MS}ms`)
    this.addLog('INFO', 'fleet-manager', null, null, 'Simulation engine started')
  }

  stop(): void {
    if (!this.isRunning) {
      logger.warn('Simulation is not running')
      return
    }

    if (this.intervalHandle) {
      clearInterval(this.intervalHandle)
      this.intervalHandle = null
    }

    this.isRunning = false
    logger.info('Simulation stopped')
    this.addLog('INFO', 'fleet-manager', null, null, 'Simulation engine stopped')
  }

  // -----------------------------------------------------------------
  // Simulation control: pause / resume / speed / reset / trigger failure
  // -----------------------------------------------------------------

  pause(): void {
    if (!this.isRunning) {
      logger.warn('Cannot pause - simulation is not running')
      return
    }
    this.isPaused = true
    logger.info('Simulation paused')
    this.addLog('INFO', 'fleet-manager', null, null, 'Simulation paused')
  }

  resume(): void {
    if (!this.isRunning) {
      logger.warn('Cannot resume - simulation is not running')
      return
    }
    this.isPaused = false
    logger.info('Simulation resumed')
    this.addLog('INFO', 'fleet-manager', null, null, 'Simulation resumed')
  }

  setSpeed(multiplier: number): void {
    const allowed = [1, 2, 5, 10]
    if (!allowed.includes(multiplier)) {
      logger.warn(`Invalid speed multiplier: ${multiplier}. Allowed: ${allowed.join(', ')}`)
      return
    }
    this.speedMultiplier = multiplier
    logger.info(`Simulation speed set to ${multiplier}x`)
    this.addLog('INFO', 'fleet-manager', null, null, `Simulation speed set to ${multiplier}x`)
  }

  reset(): void {
    // Stop tick loop temporarily
    const wasRunning = this.isRunning
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle)
      this.intervalHandle = null
    }

    // Reset robots to initial state
    this.robots.clear()
    this.taskDestinations.clear()
    this.robotNames.clear()
    this.taskPositionHistory.clear()
    this.collisionCooldowns.clear()
    this.taskPendingSince.clear()
    this.taskLastProgress.clear()
    this.taskStallTicks.clear()
    this.robotFloors.clear()
    this.floorTransitions.clear()
    this.emergencyMode = false
    this.emergencyActivatedAt = null
    this.pausedTaskIds.clear()
    this.detectedAnomalies = []
    this.batteryHistory.clear()
    this.taskTickCounters.clear()
    this.chargingQueue = []
    this.slaTrend = []
    this.slaBreaches = []
    this.robotMessageBuffer = []

    for (const def of this.initialRobotDefs) {
      const robot: Robot = {
        ...def,
        position: { ...def.position },
        lastSeen: isoNow(),
        sensorData: null,
        maintenanceRequired: false,
        chargeCycles: randomInt(40, 120),
      }
      robot.sensorData = buildSensorData(robot)
      this.robots.set(robot.id, robot)
      this.robotNames.set(robot.id, robot.name)
      this.robotFloors.set(robot.id, 1)
    }

    // Clear tasks and re-seed
    this.tasks.clear()
    this.seedTasks()

    // Clear alerts and logs, re-seed
    this.alerts = []
    this.logs = []
    this.seedAlerts()
    this.seedLogs()

    // Reset counters
    this.tickCount = 0
    this.isPaused = false
    this.speedMultiplier = 1
    this.startedAt = isoNow()

    // Restart if it was running
    if (wasRunning) {
      this.isRunning = true
      this.intervalHandle = setInterval(() => {
        this.tick()
      }, TICK_INTERVAL_MS)
    }

    logger.info('Simulation reset to initial state')
    this.addLog('INFO', 'fleet-manager', null, null, 'Simulation reset to initial state')

    // Broadcast full state update
    this.emit(WS_EVENTS.FLEET_STATUS, {
      robots: this.getRobots(),
      kpis: this.getKPIs(),
    })
  }

  triggerFailure(): { robotId: string; robotName: string; failureMessage: string } | null {
    const activeRobots = Array.from(this.robots.values()).filter(
      (r) => r.status === 'active' || r.status === 'idle'
    )

    if (activeRobots.length === 0) {
      logger.warn('No active/idle robots to inject failure into')
      return null
    }

    const robot = pickRandom(activeRobots)
    const failMsg = pickRandom(FAILURE_MESSAGES)

    // Fail current task if any
    if (robot.currentTask) {
      const task = this.tasks.get(robot.currentTask)
      if (task && task.status !== 'completed' && task.status !== 'cancelled') {
        task.status = 'failed'
        task.failureReason = `Injected failure: ${failMsg}`
        task.completedAt = isoNow()

        const total = robot.totalTasksCompleted + 1
        robot.successRate = round2(
          (robot.successRate * robot.totalTasksCompleted) / total
        )

        this.emit(WS_EVENTS.TASK_UPDATE, task)
        geminiDecision.recordOutcome(task.id, false, undefined, `Injected failure: ${failMsg}`)
      }
    }

    robot.status = 'error'
    robot.speed = 0
    robot.currentTask = null
    robot.currentTaskName = null
    this.taskDestinations.delete(robot.id)

    this.createAlert(
      'critical',
      `[INJECTED] ${robot.name}: ${failMsg}`,
      robot.id,
      robot.name,
      'diagnostics'
    )
    this.addLog(
      'ERROR',
      'diagnostics',
      robot.id,
      null,
      `[INJECTED FAILURE] ${robot.name}: ${failMsg}`
    )

    this.emit(WS_EVENTS.ROBOT_UPDATE, {
      id: robot.id,
      status: robot.status,
    })

    logger.warn(`Injected failure into robot ${robot.name}: ${failMsg}`)
    return { robotId: robot.id, robotName: robot.name, failureMessage: failMsg }
  }

  // -----------------------------------------------------------------
  // Emergency Mode / Code Blue
  // -----------------------------------------------------------------

  activateEmergency(): { activated: boolean; message: string } {
    if (this.emergencyMode) {
      return { activated: false, message: 'Emergency mode is already active' }
    }
    this.emergencyMode = true
    this.emergencyActivatedAt = isoNow()
    this.pausedTaskIds.clear()

    // Pause non-urgent tasks
    for (const task of this.tasks.values()) {
      if ((task.status === 'in_progress' || task.status === 'assigned') && task.priority !== 'urgent') {
        this.pausedTaskIds.add(task.id)
      }
    }

    // Route idle robots to Emergency Ward
    const emergencyPos = getLocationPosition('Emergency Ward')
    for (const robot of this.robots.values()) {
      if (robot.status === 'idle') {
        robot.status = 'active'
        robot.speed = 0.5
        this.taskDestinations.set(robot.id, emergencyPos)
        this.addLog('INFO', 'emergency-system', robot.id, null, `${robot.name} dispatched to Emergency Ward`)
      }
    }

    this.createAlert(
      'critical',
      'CODE BLUE: Emergency mode activated - all non-urgent tasks paused',
      null,
      null,
      'emergency-system',
      null,
      `Emergency activated at ${this.emergencyActivatedAt}. ${this.pausedTaskIds.size} tasks paused. Idle robots dispatched to Emergency Ward.`
    )

    this.addLog('ERROR', 'emergency-system', null, null, 'CODE BLUE: Emergency mode activated')
    this.emit(WS_EVENTS.EMERGENCY_ACTIVATED, { activatedAt: this.emergencyActivatedAt, pausedTasks: this.pausedTaskIds.size })
    return { activated: true, message: `Emergency mode activated. ${this.pausedTaskIds.size} tasks paused.` }
  }

  deactivateEmergency(): { deactivated: boolean; message: string } {
    if (!this.emergencyMode) {
      return { deactivated: false, message: 'Emergency mode is not active' }
    }
    this.emergencyMode = false
    const duration = this.emergencyActivatedAt
      ? Math.round((Date.now() - new Date(this.emergencyActivatedAt).getTime()) / 1000)
      : 0
    this.emergencyActivatedAt = null

    // Resume paused tasks
    const resumed = this.pausedTaskIds.size
    this.pausedTaskIds.clear()

    this.createAlert(
      'info',
      `Emergency mode deactivated - ${resumed} tasks resumed (duration: ${duration}s)`,
      null,
      null,
      'emergency-system',
      null,
      `Emergency mode was active for ${duration} seconds. ${resumed} paused tasks have been resumed. Normal operations restored.`
    )

    this.addLog('INFO', 'emergency-system', null, null, `Emergency mode deactivated after ${duration}s`)
    this.emit(WS_EVENTS.EMERGENCY_DEACTIVATED, { duration, resumedTasks: resumed })
    return { deactivated: true, message: `Emergency mode deactivated. ${resumed} tasks resumed.` }
  }

  isEmergencyActive(): boolean {
    return this.emergencyMode
  }

  getEmergencyStatus(): { active: boolean; activatedAt: string | null; pausedTasks: number } {
    return {
      active: this.emergencyMode,
      activatedAt: this.emergencyActivatedAt,
      pausedTasks: this.pausedTaskIds.size,
    }
  }

  getSimulationStatus() {
    const uptimeMs = Date.now() - new Date(this.startedAt).getTime()
    return {
      isRunning: this.isRunning,
      isPaused: this.isPaused,
      speed: this.speedMultiplier,
      tickCount: this.tickCount,
      startedAt: this.startedAt,
      uptimeSeconds: Math.floor(uptimeMs / 1000),
      robotCount: this.robots.size,
      activeTaskCount: Array.from(this.tasks.values()).filter(
        (t) => t.status === 'in_progress' || t.status === 'assigned'
      ).length,
    }
  }

  // =================================================================
  //  MAIN TICK
  // =================================================================

  private tick(): void {
    if (this.isPaused) return

    this.tickCount++

    // 1. Update every robot (run multiple times based on speed multiplier)
    for (let s = 0; s < this.speedMultiplier; s++) {
      for (const robot of this.robots.values()) {
        this.tickRobot(robot)
      }
    }

    // 2. Progress active tasks (speed multiplier applied)
    for (let s = 0; s < this.speedMultiplier; s++) {
      this.tickActiveTasks()
    }

    // 3. Random warning events
    this.tickRandomWarnings()

    // 4. Random failures
    this.tickRandomFailures()

    // 4.5 Collision detection
    this.checkCollisions()

    // 5.1 Auto-escalation
    this.tickEscalation()

    // 5.2 Floor transitions
    this.tickFloorTransitions()

    // 5. Auto-generate a new pending task every N ticks
    if (this.tickCount % AUTO_TASK_INTERVAL_TICKS === 0) {
      this.autoGenerateTask()
    }

    // 6. Try to assign pending tasks to idle robots (now AI-powered)
    this.tryAssignPendingTasksWithAI()

    // 7. Refresh sensor data + lastSeen on every robot
    for (const robot of this.robots.values()) {
      robot.sensorData = buildSensorData(robot)
      robot.lastSeen = isoNow()
    }

    // 8. Broadcast state updates
    this.emit(WS_EVENTS.FLEET_STATUS, {
      robots: this.getRobots(),
      kpis: this.getKPIs(),
    })

    for (const robot of this.robots.values()) {
      this.emit(WS_EVENTS.ROBOT_POSITION, {
        id: robot.id,
        position: robot.position,
        speed: robot.speed,
        location: robot.location,
        battery: robot.battery,
        floor: this.robotFloors.get(robot.id) || 1,
      })
    }

    if (this.tickCount % 5 === 0) {
      this.emit(WS_EVENTS.METRICS_UPDATE, {
        kpis: this.getKPIs(),
        chartData: this.getChartData(),
      })
    }

    // 9. Periodic AI fleet-level recommendations (~every 30 seconds at 2s tick)
    if (this.tickCount % 15 === 0) {
      this.runAIFleetRecommendation()
    }

    // 10. Anomaly detection (every 10 ticks for performance)
    if (this.tickCount % 10 === 0) {
      this.tickAnomalyDetection()
    }

    // 11. Smart charging optimizer
    this.tickSmartCharging()

    // 12. Process scheduled/recurring tasks
    this.tickScheduledTasks()

    // 13. Inter-robot messages (every 8 ticks)
    if (this.tickCount % 8 === 0) {
      this.tickRobotMessages()
    }

    // 14. Geofence violation check (every 5 ticks)
    if (this.tickCount % 5 === 0) {
      this.checkGeofenceViolations()
    }
  }

  // -----------------------------------------------------------------
  // Per-robot tick
  // -----------------------------------------------------------------

  private tickRobot(robot: Robot): void {
    switch (robot.status) {
      case 'active':
        this.tickActiveRobot(robot)
        break
      case 'charging':
        this.tickChargingRobot(robot)
        break
      case 'idle':
        this.tickIdleRobot(robot)
        break
      case 'error':
        // Self-recover with 5 % chance per tick (~40 s average)
        if (Math.random() < 0.05) {
          robot.status = 'idle'
          robot.speed = 0
          this.addLog(
            'INFO',
            'diagnostics',
            robot.id,
            null,
            `${robot.name} recovered from error state`
          )
          this.emit(WS_EVENTS.ROBOT_UPDATE, {
            id: robot.id,
            status: robot.status,
          })
        }
        break
      case 'offline':
        // Nothing to do
        break
    }
  }

  private tickActiveRobot(robot: Robot): void {
    // Drain battery
    robot.battery = round2(Math.max(0, robot.battery - BATTERY_DRAIN_PER_TICK))

    // Critical battery -> force charge
    if (robot.battery < BATTERY_LOW_THRESHOLD) {
      this.forceSendToCharging(robot)
      return
    }

    // Move toward task destination
    const destination = this.taskDestinations.get(robot.id)
    if (destination) {
      this.moveToward(robot, destination)
    }

    // Update human-readable location label
    robot.location = getLocationName(robot.position)
  }

  private tickChargingRobot(robot: Robot): void {
    robot.battery = round2(
      Math.min(100, robot.battery + BATTERY_CHARGE_PER_TICK)
    )
    robot.speed = 0

    if (robot.battery >= BATTERY_FULL_THRESHOLD) {
      robot.status = 'idle'
      this.addLog(
        'INFO',
        'battery-monitor',
        robot.id,
        null,
        `${robot.name} fully charged (${robot.battery}%) - now idle`
      )
      this.createAlert(
        'info',
        `${robot.name} charging complete - ready for tasks`,
        robot.id,
        robot.name,
        'battery-monitor',
        null,
        `Battery fully charged to ${robot.battery}%. Robot is now idle and available for task assignment.`
      )
      this.emit(WS_EVENTS.ROBOT_UPDATE, {
        id: robot.id,
        status: robot.status,
        battery: robot.battery,
      })
    }
  }

  private tickIdleRobot(robot: Robot): void {
    // Very slow passive drain
    robot.battery = round2(Math.max(0, robot.battery - 0.005))
    robot.speed = 0

    // If battery getting low while idle, go charge preemptively
    if (robot.battery < 25) {
      this.sendToCharging(robot)
    }
  }

  // -----------------------------------------------------------------
  // Movement
  // -----------------------------------------------------------------

  private moveToward(robot: Robot, target: Position): void {
    const dx = target.x - robot.position.x
    const dy = target.y - robot.position.y
    const distance = Math.sqrt(dx * dx + dy * dy)

    if (distance < 0.5) {
      robot.position = { ...target }
      robot.speed = 0
      return
    }

    const step = Math.min(POSITION_STEP, distance)
    const ratio = step / distance
    const noise = () => randomBetween(-0.05, 0.05)

    robot.position = {
      x: round2(
        clamp(
          robot.position.x + dx * ratio + noise(),
          0,
          HOSPITAL_MAP.width
        )
      ),
      y: round2(
        clamp(
          robot.position.y + dy * ratio + noise(),
          0,
          HOSPITAL_MAP.height
        )
      ),
      z: 0,
    }

    let speed = round2(randomBetween(0.3, 0.6))

    // Speed zone enforcement: cap speed if robot is inside a speed zone
    const robotFloor = this.robotFloors.get(robot.id) || 1
    for (const zone of this.speedZones) {
      if (zone.floor !== robotFloor) continue
      const zdx = robot.position.x - zone.x
      const zdy = robot.position.y - zone.y
      const zDist = Math.sqrt(zdx * zdx + zdy * zdy)
      if (zDist <= zone.radius) {
        speed = Math.min(speed, zone.maxSpeed)
      }
    }

    robot.speed = speed
  }

  // -----------------------------------------------------------------
  // Task auto-escalation
  // -----------------------------------------------------------------

  private tickEscalation(): void {
    for (const task of this.tasks.values()) {
      // Track pending tasks
      if (task.status === 'pending') {
        if (!this.taskPendingSince.has(task.id)) {
          this.taskPendingSince.set(task.id, this.tickCount)
        }
        const pendingTicks = this.tickCount - this.taskPendingSince.get(task.id)!
        if (pendingTicks > 0 && pendingTicks % ESCALATION_PENDING_TICKS === 0) {
          this.escalateTask(task, `Pending for ${pendingTicks * 2}s without assignment`)
        }
      } else {
        this.taskPendingSince.delete(task.id)
      }

      // Track stalled in-progress tasks
      if (task.status === 'in_progress') {
        const lastProgress = this.taskLastProgress.get(task.id) ?? task.progress
        if (task.progress === lastProgress) {
          const stall = (this.taskStallTicks.get(task.id) || 0) + 1
          this.taskStallTicks.set(task.id, stall)
          if (stall > 0 && stall % ESCALATION_STALL_TICKS === 0) {
            this.escalateTask(task, `No progress for ${stall * 2}s (stalled at ${task.progress}%)`)
          }
        } else {
          this.taskStallTicks.set(task.id, 0)
        }
        this.taskLastProgress.set(task.id, task.progress)
      } else {
        this.taskStallTicks.delete(task.id)
        this.taskLastProgress.delete(task.id)
      }
    }
  }

  // -----------------------------------------------------------------
  // Floor transitions
  // -----------------------------------------------------------------

  private tickFloorTransitions(): void {
    for (const [robotId, transition] of this.floorTransitions) {
      transition.ticksRemaining--
      if (transition.ticksRemaining <= 0) {
        this.robotFloors.set(robotId, transition.targetFloor)
        this.floorTransitions.delete(robotId)
        const robot = this.robots.get(robotId)
        if (robot) {
          this.addLog('INFO', 'nav-system', robotId, null, `${robot.name} arrived at floor ${transition.targetFloor}`)
        }
      }
    }
  }

  private escalateTask(task: Task, reason: string): void {
    const priorityLevels: TaskPriority[] = ['low', 'medium', 'high', 'urgent']
    const currentIdx = priorityLevels.indexOf(task.priority)
    if (currentIdx < priorityLevels.length - 1) {
      const oldPriority = task.priority
      task.priority = priorityLevels[currentIdx + 1]

      this.createAlert(
        'warning',
        `Task ${task.id} escalated: ${oldPriority} -> ${task.priority}. Reason: ${reason}`,
        task.assignedRobot,
        task.assignedRobotName,
        'escalation-engine',
        task.id,
        `Auto-escalation triggered. ${reason}. Task type: ${task.type}, from ${task.pickupLocation} to ${task.deliveryLocation}.`
      )

      this.addLog(
        'WARN',
        'escalation-engine',
        task.assignedRobot,
        task.id,
        `Task escalated from ${oldPriority} to ${task.priority}: ${reason}`
      )

      this.emit(WS_EVENTS.TASK_ESCALATED, {
        taskId: task.id,
        oldPriority,
        newPriority: task.priority,
        reason,
        timestamp: isoNow(),
      })

      this.emit(WS_EVENTS.TASK_UPDATE, task)
    }
  }

  // -----------------------------------------------------------------
  // Task progress
  // -----------------------------------------------------------------

  private tickActiveTasks(): void {
    for (const task of this.tasks.values()) {
      if (task.status !== 'in_progress') continue
      if (!task.assignedRobot) continue
      // Skip non-urgent tasks during emergency
      if (this.emergencyMode && this.pausedTaskIds.has(task.id)) continue

      const robot = this.robots.get(task.assignedRobot)
      if (!robot || robot.status !== 'active') continue

      // Record position for path replay
      if (!this.taskPositionHistory.has(task.id)) {
        this.taskPositionHistory.set(task.id, [])
      }
      const history = this.taskPositionHistory.get(task.id)!
      history.push({
        timestamp: isoNow(),
        position: { ...robot.position },
        battery: robot.battery,
        speed: robot.speed,
      })
      // Cap history length
      if (history.length > 500) {
        history.splice(0, history.length - 500)
      }

      const increment = randomInt(TASK_PROGRESS_MIN, TASK_PROGRESS_MAX)
      task.progress = Math.min(100, task.progress + increment)

      if (task.progress >= 100) {
        this.completeTask(task, robot)
      }
    }
  }

  private completeTask(task: Task, robot: Robot): void {
    task.status = 'completed'
    task.progress = 100
    task.completedAt = isoNow()

    if (task.startedAt) {
      task.actualTime = Math.round(
        (Date.now() - new Date(task.startedAt).getTime()) / 1000
      )
    }

    // Update robot
    robot.status = 'idle'
    robot.speed = 0
    robot.currentTask = null
    robot.currentTaskName = null
    robot.totalTasksCompleted++

    // Recalculate success rate (weighted running average)
    const total = robot.totalTasksCompleted
    robot.successRate = round2(
      ((robot.successRate * (total - 1)) + 100) / total
    )

    this.taskDestinations.delete(robot.id)

    // Activate next queued task for this robot (if any)
    this.activateNextTaskForRobot(robot)

    const durationStr = task.actualTime
      ? `${Math.floor(task.actualTime / 60)}m ${task.actualTime % 60}s`
      : 'N/A'
    this.addLog(
      'INFO',
      'task-manager',
      robot.id,
      task.id,
      `Task "${TASK_TYPE_LABELS[task.type]}" completed by ${robot.name} in ${durationStr}`
    )
    this.createAlert(
      'info',
      `${robot.name} completed: ${TASK_TYPE_LABELS[task.type]} to ${task.deliveryLocation}`,
      robot.id,
      robot.name,
      'task-manager',
      task.id,
      `Delivery from ${task.pickupLocation} to ${task.deliveryLocation} completed in ${durationStr}. Robot battery at ${robot.battery}%.`
    )

    this.emit(WS_EVENTS.TASK_UPDATE, task)
    this.emit(WS_EVENTS.ROBOT_UPDATE, {
      id: robot.id,
      status: robot.status,
      currentTask: robot.currentTask,
    })

    // Record decision outcome for AI tracking
    geminiDecision.recordOutcome(task.id, true, task.actualTime || undefined, `Completed by ${robot.name}`)

    logger.debug(`Task ${task.id} completed by ${robot.name}`)
  }

  private activateNextTaskForRobot(robot: Robot): void {
    for (const task of this.tasks.values()) {
      if (task.assignedRobot === robot.id && task.status === 'assigned') {
        task.status = 'in_progress'
        task.startedAt = isoNow()
        robot.status = 'active'
        robot.currentTask = task.id
        robot.currentTaskName = TASK_TYPE_LABELS[task.type]
        robot.speed = round2(randomBetween(0.3, 0.5))

        this.taskDestinations.set(
          robot.id,
          getLocationPosition(task.deliveryLocation)
        )

        this.addLog(
          'INFO',
          'task-manager',
          robot.id,
          task.id,
          `${robot.name} starting next task: ${TASK_TYPE_LABELS[task.type]}`
        )
        this.emit(WS_EVENTS.TASK_UPDATE, task)
        return
      }
    }
  }

  // -----------------------------------------------------------------
  // AI-powered task assignment (calls Gemini with fallback)
  // -----------------------------------------------------------------

  private tryAssignPendingTasksWithAI(): void {
    const priorityOrder: Record<TaskPriority, number> = {
      urgent: 0,
      high: 1,
      medium: 2,
      low: 3,
    }

    // During emergency, only assign urgent tasks
    const pending = Array.from(this.tasks.values())
      .filter((t) => t.status === 'pending' && (!this.emergencyMode || t.priority === 'urgent'))
      .sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority])

    if (pending.length === 0) return

    const availableRobots = Array.from(this.robots.values()).filter(
      (r) => r.status === 'idle' && r.battery > 20
    )

    if (availableRobots.length === 0) return

    const allRobots = this.getRobots()
    const recentDecisions = geminiDecision.getRecentDecisions(5)

    // Process each pending task asynchronously (non-blocking)
    for (const task of pending) {
      // Re-check available robots for each task (previous assignment may have
      // taken a robot out of the idle pool)
      const currentlyAvailable = Array.from(this.robots.values()).filter(
        (r) => r.status === 'idle' && r.battery > 20
      )
      if (currentlyAvailable.length === 0) break

      // Fire-and-forget: async AI decision that won't block the tick loop
      this.assignTaskWithAI(task, currentlyAvailable, allRobots, recentDecisions)
        .catch((err) => {
          logger.error('AI task assignment error (non-blocking)', { error: err, taskId: task.id })
          // Synchronous fallback: use the original scoring algorithm
          const best = this.findBestRobot(task)
          if (best) {
            this.assignTaskToRobot(task, best, 'fallback')
          }
        })
    }
  }

  private async assignTaskWithAI(
    task: Task,
    availableRobots: Robot[],
    allRobots: Robot[],
    recentDecisions: ReturnType<typeof geminiDecision.getRecentDecisions>
  ): Promise<void> {
    // Double-check task is still pending (may have been assigned in a
    // parallel call)
    if (task.status !== 'pending') return

    const result = await geminiDecision.decideTaskAssignment(
      task,
      availableRobots,
      allRobots,
      recentDecisions
    )

    if (!result) {
      // No robot selected (Gemini + fallback both returned null)
      return
    }

    // Verify robot is still available (status may have changed while
    // waiting for Gemini)
    const robot = this.robots.get(result.robotId)
    if (!robot || robot.status !== 'idle' || robot.battery <= 20) {
      logger.warn('AI-selected robot no longer available, falling back', {
        robotId: result.robotId,
        taskId: task.id,
      })
      const fallback = this.findBestRobot(task)
      if (fallback) {
        this.assignTaskToRobot(task, fallback, 'fallback')
      }
      return
    }

    // Verify task is still pending
    if (task.status !== 'pending') return

    this.assignTaskToRobot(task, robot, result.decision.model)

    // Emit AI decision via WebSocket
    this.emit(WS_EVENTS.AI_DECISION, result.decision)

    // Generate and emit coordination reasoning (non-blocking)
    const candidates = allRobots.map(r => ({
      id: r.id,
      name: r.name,
      status: r.status,
      battery: r.battery,
      location: r.location,
      currentTask: r.currentTaskName || null,
    }))
    geminiAI
      .getCoordinationReasoning(
        task.id,
        task.type,
        robot.id,
        candidates,
        result.decision.decision.confidence
      )
      .then((coordDecision) => {
        this.emit(WS_EVENTS.COORDINATION_DECISION, coordDecision)
      })
      .catch((err) => {
        logger.error('Coordination reasoning error (non-blocking)', { error: err })
      })

    logger.info('AI task assignment completed', {
      taskId: task.id,
      robotId: robot.id,
      robotName: robot.name,
      model: result.decision.model,
      confidence: result.decision.decision.confidence,
    })
  }

  // -----------------------------------------------------------------
  // AI fleet-level recommendation (runs periodically, non-blocking)
  // -----------------------------------------------------------------

  private runAIFleetRecommendation(): void {
    const robots = this.getRobots()
    const tasks = this.getTasks()
    const alerts = this.getAlerts()

    geminiDecision
      .decideFleetAction(robots, tasks, alerts)
      .then((recommendation) => {
        if (recommendation.recommendations.length > 0) {
          this.emit(WS_EVENTS.AI_FLEET_RECOMMENDATION, recommendation)
          logger.info('AI fleet recommendation generated', {
            count: recommendation.recommendations.length,
            model: recommendation.model,
          })
        }
      })
      .catch((err) => {
        logger.error('AI fleet recommendation error (non-blocking)', { error: err })
      })
  }

  // -----------------------------------------------------------------
  // Original scoring algorithm (kept as fallback)
  // -----------------------------------------------------------------

  private tryAssignPendingTasks(): void {
    const priorityOrder: Record<TaskPriority, number> = {
      urgent: 0,
      high: 1,
      medium: 2,
      low: 3,
    }

    const pending = Array.from(this.tasks.values())
      .filter((t) => t.status === 'pending')
      .sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority])

    for (const task of pending) {
      const best = this.findBestRobot(task)
      if (best) {
        this.assignTaskToRobot(task, best, 'fallback')
      }
    }
  }

  private findBestRobot(task: Task): Robot | null {
    const idle = Array.from(this.robots.values()).filter(
      (r) => r.status === 'idle' && r.battery > 20
    )
    if (idle.length === 0) return null

    const pickupPos = getLocationPosition(task.pickupLocation)
    let bestRobot: Robot | null = null
    let bestScore = -Infinity

    for (const robot of idle) {
      const distance = getDistance(robot.position, pickupPos)
      const distanceScore = distance > 0 ? (1 / distance) * 40 : 40
      const batteryScore = (robot.battery / 100) * 30
      const successScore = (robot.successRate / 100) * 30
      const score = distanceScore + batteryScore + successScore

      if (score > bestScore) {
        bestScore = score
        bestRobot = robot
      }
    }

    return bestRobot
  }

  private assignTaskToRobot(task: Task, robot: Robot, assignmentModel: 'gemini' | 'fallback' = 'fallback'): void {
    task.status = 'assigned'
    task.assignedRobot = robot.id
    task.assignedRobotName = robot.name
    task.assignedAt = isoNow()
    task.estimatedTime = Math.round(
      getDistance(robot.position, getLocationPosition(task.pickupLocation)) *
        10 +
        getDistance(
          getLocationPosition(task.pickupLocation),
          getLocationPosition(task.deliveryLocation)
        ) *
          10
    )

    // If robot has no current task, start immediately
    if (!robot.currentTask) {
      task.status = 'in_progress'
      task.startedAt = isoNow()
      robot.status = 'active'
      robot.currentTask = task.id
      robot.currentTaskName = TASK_TYPE_LABELS[task.type]
      robot.speed = round2(randomBetween(0.3, 0.5))
      this.taskDestinations.set(
        robot.id,
        getLocationPosition(task.deliveryLocation)
      )
    }

    const sourceLabel = assignmentModel === 'gemini' ? 'AI-assigned' : 'score-based'
    this.addLog(
      'INFO',
      'task-manager',
      robot.id,
      task.id,
      `Task "${TASK_TYPE_LABELS[task.type]}" assigned to ${robot.name} (${sourceLabel})`
    )
    this.emit(WS_EVENTS.TASK_UPDATE, task)
    this.emit(WS_EVENTS.ROBOT_UPDATE, {
      id: robot.id,
      status: robot.status,
      currentTask: robot.currentTask,
    })
  }

  // -----------------------------------------------------------------
  // Charging
  // -----------------------------------------------------------------

  private forceSendToCharging(robot: Robot): void {
    // Fail current task
    if (robot.currentTask) {
      const task = this.tasks.get(robot.currentTask)
      if (
        task &&
        (task.status === 'in_progress' || task.status === 'assigned')
      ) {
        task.status = 'failed'
        task.failureReason = `Robot ${robot.name} battery critically low (${robot.battery}%)`
        task.completedAt = isoNow()

        const total = robot.totalTasksCompleted + 1
        robot.successRate = round2(
          (robot.successRate * robot.totalTasksCompleted) / total
        )

        this.addLog(
          'ERROR',
          'battery-monitor',
          robot.id,
          task.id,
          `Task failed: ${robot.name} battery critically low at ${robot.battery}%`
        )
        this.createAlert(
          'critical',
          `${robot.name} battery critically low (${robot.battery}%) - task failed, forced charging`,
          robot.id,
          robot.name,
          'battery-monitor',
          task.id,
          `Battery dropped below ${BATTERY_LOW_THRESHOLD}% threshold (current: ${robot.battery}%). Task "${task.type}" was reassigned. Robot redirected to nearest charging station.`
        )
        this.emit(WS_EVENTS.TASK_UPDATE, task)
        geminiDecision.recordOutcome(task.id, false, undefined, `Battery critically low (${robot.battery}%)`)
      }
    }

    this.sendToCharging(robot)
  }

  private sendToCharging(robot: Robot): void {
    robot.status = 'charging'
    robot.currentTask = null
    robot.currentTaskName = null
    robot.speed = 0
    robot.chargeCycles++

    const station = nearestChargingStation(robot.position)
    robot.position = { ...station }
    robot.location = getLocationName(station)

    this.taskDestinations.delete(robot.id)

    this.addLog(
      'INFO',
      'battery-monitor',
      robot.id,
      null,
      `${robot.name} sent to charging at ${robot.location} (battery: ${robot.battery}%)`
    )
    this.emit(WS_EVENTS.ROBOT_UPDATE, {
      id: robot.id,
      status: robot.status,
      battery: robot.battery,
      position: robot.position,
    })
  }

  // -----------------------------------------------------------------
  // Random events
  // -----------------------------------------------------------------

  private tickRandomWarnings(): void {
    for (const robot of this.robots.values()) {
      if (robot.status !== 'active') continue
      if (Math.random() >= RANDOM_WARNING_CHANCE) continue

      const msg = pickRandom(WARNING_MESSAGES)
      this.createAlert(
        'warning',
        `${robot.name}: ${msg}`,
        robot.id,
        robot.name,
        'obstacle-detection',
        robot.currentTask,
        `Robot at position (${robot.position.x}, ${robot.position.y}). Speed reduced from ${robot.speed} m/s. Current location: ${robot.location}.`
      )
      this.addLog(
        'WARN',
        'obstacle-detection',
        robot.id,
        robot.currentTask,
        `${robot.name}: ${msg}`
      )
      robot.speed = round2(Math.max(0.1, robot.speed * 0.5))
    }
  }

  private tickRandomFailures(): void {
    for (const robot of this.robots.values()) {
      if (robot.status !== 'active') continue
      if (Math.random() >= RANDOM_FAILURE_CHANCE) continue

      const failMsg = pickRandom(FAILURE_MESSAGES)

      // Fail current task
      if (robot.currentTask) {
        const task = this.tasks.get(robot.currentTask)
        if (task) {
          task.status = 'failed'
          task.failureReason = failMsg
          task.completedAt = isoNow()

          const total = robot.totalTasksCompleted + 1
          robot.successRate = round2(
            (robot.successRate * robot.totalTasksCompleted) / total
          )

          this.emit(WS_EVENTS.TASK_UPDATE, task)
          geminiDecision.recordOutcome(task.id, false, undefined, `Random failure: ${failMsg}`)
        }
      }

      robot.status = 'error'
      robot.speed = 0
      robot.currentTask = null
      robot.currentTaskName = null
      this.taskDestinations.delete(robot.id)

      this.createAlert(
        'critical',
        `${robot.name}: ${failMsg}`,
        robot.id,
        robot.name,
        'diagnostics',
        robot.currentTask,
        `Robot entered error state at ${robot.location}. All tasks for this robot have been failed. Manual or automatic recovery required.`
      )
      this.addLog(
        'ERROR',
        'diagnostics',
        robot.id,
        null,
        `${robot.name} failure: ${failMsg}`
      )

      this.emit(WS_EVENTS.ROBOT_UPDATE, {
        id: robot.id,
        status: robot.status,
      })

      logger.warn(`Robot ${robot.name} entered error state: ${failMsg}`)

      // Auto-generate incident report for robot error
      this.generateIncidentReport('robot_error', robot.id)
    }
  }

  // -----------------------------------------------------------------
  // Collision detection & avoidance
  // -----------------------------------------------------------------

  private checkCollisions(): void {
    const activeRobots = Array.from(this.robots.values()).filter(
      r => r.status === 'active'
    )

    for (let i = 0; i < activeRobots.length; i++) {
      for (let j = i + 1; j < activeRobots.length; j++) {
        const r1 = activeRobots[i]
        const r2 = activeRobots[j]

        const dx = r1.position.x - r2.position.x
        const dy = r1.position.y - r2.position.y
        const distance = Math.sqrt(dx * dx + dy * dy)

        if (distance < 2) {
          const pairKey = [r1.id, r2.id].sort().join(':')

          // Check cooldown (don't spam warnings)
          const cooldown = this.collisionCooldowns.get(pairKey) || 0
          if (cooldown > 0) {
            this.collisionCooldowns.set(pairKey, cooldown - 1)
            continue
          }

          // Pause the slower robot for 2 ticks
          const slower = r1.speed <= r2.speed ? r1 : r2
          const faster = slower === r1 ? r2 : r1

          // Temporarily reduce speed
          slower.speed = 0

          // Set cooldown to avoid repeated warnings
          this.collisionCooldowns.set(pairKey, 5)

          // Create alert
          this.createAlert(
            'warning',
            `Collision warning: ${r1.name} and ${r2.name} are ${distance.toFixed(1)}m apart`,
            slower.id,
            slower.name,
            'collision-detection',
            null,
            `${slower.name} paused to avoid collision with ${faster.name}. Distance: ${distance.toFixed(1)}m at position (${r1.position.x.toFixed(1)}, ${r1.position.y.toFixed(1)})`
          )

          this.addLog(
            'WARN',
            'collision-detection',
            slower.id,
            null,
            `Collision avoidance: ${slower.name} paused near ${faster.name} (distance: ${distance.toFixed(1)}m)`
          )

          // Emit collision warning event
          this.emit(WS_EVENTS.COLLISION_WARNING, {
            robot1: { id: r1.id, name: r1.name, position: { ...r1.position } },
            robot2: { id: r2.id, name: r2.name, position: { ...r2.position } },
            distance: round2(distance),
            pausedRobot: slower.id,
            timestamp: isoNow(),
          })

          logger.warn(`Collision warning: ${r1.name} <-> ${r2.name}, distance=${distance.toFixed(2)}`)

          // Auto-generate incident report for collision
          this.generateIncidentReport('collision', slower.id)
        }
      }
    }

    // Decay cooldowns for pairs no longer close
    for (const [key, value] of this.collisionCooldowns) {
      if (value <= 0) {
        this.collisionCooldowns.delete(key)
      }
    }
  }

  // -----------------------------------------------------------------
  // Auto-generate task
  // -----------------------------------------------------------------

  private autoGenerateTask(): void {
    const locations = getAllDeliveryLocations()
    const specialLocations = [
      'Pharmacy',
      'Laboratory',
      'Supply Storage',
      'Radiology',
    ]
    const type = pickRandom(TASK_TYPES)

    let pickup: string
    let delivery: string

    switch (type) {
      case 'medication':
        pickup = 'Pharmacy'
        delivery = pickRandom(locations)
        break
      case 'lab_sample':
        pickup = pickRandom(locations)
        delivery = 'Laboratory'
        break
      case 'supplies':
        pickup = 'Supply Storage'
        delivery = pickRandom(locations)
        break
      case 'equipment':
        pickup = pickRandom(specialLocations)
        delivery = pickRandom(locations)
        break
      default:
        pickup = pickRandom(locations)
        delivery = pickRandom(locations)
    }

    while (delivery === pickup) {
      delivery = pickRandom(locations)
    }

    const task = this.buildTask({
      id: generateId('task'),
      type,
      status: 'pending',
      priority: pickRandom(TASK_PRIORITIES),
      pickupLocation: pickup,
      deliveryLocation: delivery,
      specialInstructions: '',
      createdBy: pickRandom(['System', 'Auto-dispatch', 'Nurse Station']),
    })

    this.tasks.set(task.id, task)
    this.addLog(
      'INFO',
      'task-manager',
      null,
      task.id,
      `New task auto-generated: ${TASK_TYPE_LABELS[task.type]} from ${task.pickupLocation} to ${task.deliveryLocation}`
    )
    this.emit(WS_EVENTS.TASK_CREATED, task)
    logger.debug(`Auto-generated task ${task.id}: ${task.type}`)
  }

  // -----------------------------------------------------------------
  // Anomaly Detection (called every 10 ticks)
  // -----------------------------------------------------------------

  private tickAnomalyDetection(): void {
    // Update battery history for every robot
    for (const robot of this.robots.values()) {
      const history = this.batteryHistory.get(robot.id) || []
      history.push(robot.battery)
      if (history.length > 10) {
        history.splice(0, history.length - 10)
      }
      this.batteryHistory.set(robot.id, history)
    }

    // Update task tick counters for in-progress tasks
    for (const task of this.tasks.values()) {
      if (task.status === 'in_progress') {
        const current = this.taskTickCounters.get(task.id) || 0
        this.taskTickCounters.set(task.id, current + 10) // called every 10 ticks
      } else {
        this.taskTickCounters.delete(task.id)
      }
    }

    // Rule 1: Slow Robot — task in_progress for > 20 ticks
    for (const task of this.tasks.values()) {
      if (task.status !== 'in_progress' || !task.assignedRobot) continue
      const ticksActive = this.taskTickCounters.get(task.id) || 0
      if (ticksActive > 20) {
        const robot = this.robots.get(task.assignedRobot)
        const robotName = robot?.name || task.assignedRobot
        const taskLabel = TASK_TYPE_LABELS[task.type] || task.type
        this.addAnomaly(
          'slow_robot',
          'warning',
          `Slow Task: ${robotName}`,
          `${robotName} is taking unusually long on task ${taskLabel} (${ticksActive} ticks at ${task.progress}% progress)`,
          task.assignedRobot,
          0.75
        )
      }
    }

    // Rule 2: Battery Drain — battery dropped > 15% in last 10 ticks
    for (const robot of this.robots.values()) {
      const history = this.batteryHistory.get(robot.id)
      if (!history || history.length < 2) continue
      const oldest = history[0]
      const newest = history[history.length - 1]
      const drop = oldest - newest
      if (drop > 15) {
        this.addAnomaly(
          'battery_drain',
          'critical',
          `Rapid Battery Drain: ${robot.name}`,
          `${robot.name} experiencing rapid battery drain (${round2(drop)}% drop in last ${history.length} readings, now at ${round2(newest)}%)`,
          robot.id,
          0.9
        )
      }
    }

    // Rule 3: Repeated Failures — 3+ failed tasks for a robot
    const failedCountByRobot = new Map<string, number>()
    for (const task of this.tasks.values()) {
      if (task.status === 'failed' && task.assignedRobot) {
        failedCountByRobot.set(
          task.assignedRobot,
          (failedCountByRobot.get(task.assignedRobot) || 0) + 1
        )
      }
    }
    for (const [robotId, count] of failedCountByRobot) {
      if (count >= 3) {
        const robot = this.robots.get(robotId)
        const robotName = robot?.name || robotId
        this.addAnomaly(
          'repeated_failures',
          'critical',
          `Failure Pattern: ${robotName}`,
          `${robotName} has an unusual failure pattern (${count} failed tasks)`,
          robotId,
          0.85
        )
      }
    }

    // Rule 4: Idle with Pending — 3+ pending tasks but idle robots exist
    const pendingTasks = Array.from(this.tasks.values()).filter(t => t.status === 'pending')
    const idleRobots = Array.from(this.robots.values()).filter(r => r.status === 'idle')
    if (pendingTasks.length >= 3 && idleRobots.length > 0) {
      this.addAnomaly(
        'idle_with_pending',
        'warning',
        'Fleet Underutilization Detected',
        `${pendingTasks.length} tasks pending but ${idleRobots.length} robot(s) idle — fleet underutilization detected`,
        null,
        0.7
      )
    }
  }

  private addAnomaly(
    type: 'slow_robot' | 'battery_drain' | 'repeated_failures' | 'idle_with_pending',
    severity: 'info' | 'warning' | 'critical',
    title: string,
    description: string,
    robotId: string | null,
    confidence: number
  ): void {
    // Deduplicate: don't add if same type + robotId already exists in recent anomalies
    const existing = this.detectedAnomalies.find(
      a => a.type === type && a.robotId === robotId
    )
    if (existing) return

    const anomaly = {
      id: generateId('anomaly'),
      type,
      severity,
      title,
      description,
      robotId,
      detectedAt: isoNow(),
      confidence,
    }

    this.detectedAnomalies.unshift(anomaly)
    // Ring buffer: keep max 20
    if (this.detectedAnomalies.length > 20) {
      this.detectedAnomalies = this.detectedAnomalies.slice(0, 20)
    }

    this.emit(WS_EVENTS.ANOMALY_DETECTED, anomaly)
    logger.info(`Anomaly detected: ${title}`, { type, severity, robotId })
  }

  // -----------------------------------------------------------------
  // Smart Charging Optimizer
  // -----------------------------------------------------------------

  private tickSmartCharging(): void {
    const chargingRobots = Array.from(this.robots.values()).filter(
      (r) => r.status === 'charging'
    )

    // When a charging robot reaches 95%, dequeue next robot
    for (const robot of chargingRobots) {
      if (robot.battery >= BATTERY_FULL_THRESHOLD && this.chargingQueue.length > 0) {
        const nextId = this.chargingQueue.shift()!
        const nextRobot = this.robots.get(nextId)
        if (nextRobot && nextRobot.status === 'idle') {
          this.sendToCharging(nextRobot)
          this.addLog(
            'INFO',
            'charging-optimizer',
            nextRobot.id,
            null,
            `${nextRobot.name} dequeued and sent to charge (slot freed by ${robot.name})`
          )
        }
      }
    }

    // Check robots with low battery
    for (const robot of this.robots.values()) {
      if (robot.status === 'charging' || robot.status === 'error' || robot.status === 'offline') continue
      if (robot.battery >= 20) continue
      if (robot.status !== 'idle') continue
      if (this.chargingQueue.includes(robot.id)) continue

      const currentCharging = Array.from(this.robots.values()).filter(
        (r) => r.status === 'charging'
      ).length

      if (currentCharging < MAX_CONCURRENT_CHARGING) {
        this.sendToCharging(robot)
        this.addLog('INFO', 'charging-optimizer', robot.id, null,
          `${robot.name} auto-sent to charge (battery: ${robot.battery}%)`)
      } else {
        this.chargingQueue.push(robot.id)
        this.addLog('INFO', 'charging-optimizer', robot.id, null,
          `${robot.name} queued for charging (all ${MAX_CONCURRENT_CHARGING} bays occupied, position ${this.chargingQueue.length})`)
      }
    }
  }

  getChargingSchedule(): {
    currentlyCharging: Array<{ robotId: string; robotName: string; battery: number; status: string }>
    queue: Array<{ robotId: string; robotName: string; battery: number; position: number }>
    recommendations: Array<{ robotId: string; robotName: string; battery: number; status: string; recommendation: string }>
    optimalSchedule: Array<{ robotId: string; robotName: string; battery: number; recommendedChargeAt: string; priority: string; reason: string }>
  } {
    const robots = this.getRobots()
    const currentlyCharging = robots
      .filter((r) => r.status === 'charging')
      .map((r) => ({ robotId: r.id, robotName: r.name, battery: r.battery, status: r.status }))

    const queue = this.chargingQueue.map((id, idx) => {
      const robot = this.robots.get(id)
      return { robotId: id, robotName: robot?.name || id, battery: robot?.battery ?? 0, position: idx + 1 }
    })

    const recommendations = robots.map((r) => {
      let recommendation: string
      if (r.status === 'charging') {
        const ticks = Math.ceil((BATTERY_FULL_THRESHOLD - r.battery) / BATTERY_CHARGE_PER_TICK)
        recommendation = `Currently charging. Full in ~${Math.round(ticks * (TICK_INTERVAL_MS / 1000))}s`
      } else if (r.battery < 20) {
        recommendation = 'Critical - charge immediately'
      } else if (r.battery < 40) {
        recommendation = 'Low battery - schedule charge soon'
      } else if (r.battery < 60) {
        recommendation = 'Moderate - charge after current task'
      } else {
        recommendation = 'Battery healthy - no charge needed'
      }
      return { robotId: r.id, robotName: r.name, battery: r.battery, status: r.status, recommendation }
    })

    const optimalSchedule = robots.map((r) => {
      let priority: string
      let reason: string
      let recommendedChargeAt: string
      if (r.status === 'charging') {
        priority = 'active'
        reason = `Currently charging (${round2(r.battery)}%)`
        const ticks = Math.ceil((BATTERY_FULL_THRESHOLD - r.battery) / BATTERY_CHARGE_PER_TICK)
        recommendedChargeAt = `Full in ~${Math.round(ticks * (TICK_INTERVAL_MS / 1000))}s`
      } else if (r.battery < 20) {
        priority = 'critical'
        reason = `Battery critically low at ${round2(r.battery)}%`
        recommendedChargeAt = 'Immediately'
      } else if (r.battery < 40) {
        priority = 'high'
        reason = `Battery below 40% (${round2(r.battery)}%), approaching low threshold`
        const ticks = Math.ceil((r.battery - 15) / BATTERY_DRAIN_PER_TICK)
        recommendedChargeAt = `Within ${Math.round(ticks * (TICK_INTERVAL_MS / 1000) / 60)} minutes`
      } else if (r.battery < 60) {
        priority = 'medium'
        reason = `Battery at ${round2(r.battery)}%, plan charging during idle periods`
        recommendedChargeAt = 'After current task cycle'
      } else {
        priority = 'low'
        reason = `Battery healthy at ${round2(r.battery)}%`
        recommendedChargeAt = 'No immediate charge needed'
      }
      return { robotId: r.id, robotName: r.name, battery: round2(r.battery), recommendedChargeAt, priority, reason }
    })

    return { currentlyCharging, queue, recommendations, optimalSchedule }
  }

  requestCharge(robotId: string): { success: boolean; message: string } {
    const robot = this.robots.get(robotId)
    if (!robot) return { success: false, message: `Robot '${robotId}' not found` }
    if (robot.status === 'charging') return { success: false, message: `${robot.name} is already charging` }
    if (this.chargingQueue.includes(robotId)) return { success: false, message: `${robot.name} is already in the charging queue` }

    const chargingCount = Array.from(this.robots.values()).filter((r) => r.status === 'charging').length
    if (chargingCount < MAX_CONCURRENT_CHARGING && robot.status === 'idle') {
      this.sendToCharging(robot)
      this.addLog('INFO', 'charging-optimizer', robot.id, null, `${robot.name} manually sent to charge`)
      return { success: true, message: `${robot.name} sent to charging station` }
    }

    this.chargingQueue.push(robotId)
    this.addLog('INFO', 'charging-optimizer', robot.id, null,
      `${robot.name} manually queued for charging (position ${this.chargingQueue.length})`)
    return { success: true, message: `${robot.name} queued for charging (position ${this.chargingQueue.length})` }
  }

  // -----------------------------------------------------------------
  // SLA Monitoring
  // -----------------------------------------------------------------

  getSLAMetrics(): {
    overallCompliance: number
    byPriority: Record<string, { total: number; met: number; compliance: number }>
    breaches: Array<{ taskId: string; taskType: string; priority: string; expectedTime: number; actualTime: number; robotName: string; breachedAt: string }>
    currentAtRisk: Array<{ taskId: string; taskType: string; priority: string; elapsed: number; threshold: number; percentUsed: number; robotName: string }>
    trend: number[]
  } {
    const allTasks = Array.from(this.tasks.values())
    const completedTasks = allTasks.filter((t) => t.status === 'completed' && t.actualTime != null)

    const byPriority: Record<string, { total: number; met: number; compliance: number }> = {}
    for (const priority of ['urgent', 'high', 'medium', 'low']) {
      const priorityTasks = completedTasks.filter((t) => t.priority === priority)
      const thresholdSec = (this.slaThresholds[priority] || 10) * (TICK_INTERVAL_MS / 1000) * 5
      const metCount = priorityTasks.filter((t) => (t.actualTime || 0) <= thresholdSec).length
      byPriority[priority] = {
        total: priorityTasks.length,
        met: metCount,
        compliance: priorityTasks.length > 0 ? round2((metCount / priorityTasks.length) * 100) : 100,
      }
    }

    let totalCompleted = 0
    let totalMet = 0
    for (const p of Object.values(byPriority)) { totalCompleted += p.total; totalMet += p.met }
    const overallCompliance = totalCompleted > 0 ? round2((totalMet / totalCompleted) * 100) : 100

    this.slaTrend.push(overallCompliance)
    if (this.slaTrend.length > 10) this.slaTrend = this.slaTrend.slice(-10)

    for (const task of completedTasks) {
      const thresholdSec = (this.slaThresholds[task.priority] || 10) * (TICK_INTERVAL_MS / 1000) * 5
      if ((task.actualTime || 0) > thresholdSec) {
        if (!this.slaBreaches.some((b) => b.taskId === task.id)) {
          const robot = task.assignedRobot ? this.robots.get(task.assignedRobot) : null
          this.slaBreaches.unshift({
            taskId: task.id, taskType: task.type, priority: task.priority,
            expectedTime: thresholdSec, actualTime: task.actualTime || 0,
            robotName: robot?.name || task.assignedRobotName || 'Unknown',
            breachedAt: task.completedAt || isoNow(),
          })
        }
      }
    }
    if (this.slaBreaches.length > 20) this.slaBreaches = this.slaBreaches.slice(0, 20)

    const currentAtRisk: Array<{ taskId: string; taskType: string; priority: string; elapsed: number; threshold: number; percentUsed: number; robotName: string }> = []
    for (const task of allTasks) {
      if (task.status !== 'in_progress' || !task.startedAt) continue
      const elapsed = Math.round((Date.now() - new Date(task.startedAt).getTime()) / 1000)
      const thresholdSec = (this.slaThresholds[task.priority] || 10) * (TICK_INTERVAL_MS / 1000) * 5
      const percentUsed = round2((elapsed / thresholdSec) * 100)
      if (percentUsed > 75) {
        const robot = task.assignedRobot ? this.robots.get(task.assignedRobot) : null
        currentAtRisk.push({
          taskId: task.id, taskType: task.type, priority: task.priority,
          elapsed, threshold: thresholdSec, percentUsed: Math.min(percentUsed, 999),
          robotName: robot?.name || task.assignedRobotName || 'Unknown',
        })
      }
    }

    return { overallCompliance, byPriority, breaches: [...this.slaBreaches], currentAtRisk, trend: [...this.slaTrend] }
  }

  // -----------------------------------------------------------------
  // Predictive ETA
  // -----------------------------------------------------------------

  getRobotETAs(): Array<{
    robotId: string
    robotName: string
    taskId: string
    etaSeconds: number
    distanceRemaining: number
    progress: number
    destination: string
  }> {
    const etas: Array<{
      robotId: string
      robotName: string
      taskId: string
      etaSeconds: number
      distanceRemaining: number
      progress: number
      destination: string
    }> = []

    for (const robot of this.robots.values()) {
      if (robot.status !== 'active' || !robot.currentTask) continue

      const task = this.tasks.get(robot.currentTask)
      if (!task || task.status !== 'in_progress') continue

      const destination = this.taskDestinations.get(robot.id)
      if (!destination) continue

      const dx = destination.x - robot.position.x
      const dy = destination.y - robot.position.y
      const distanceRemaining = round2(Math.sqrt(dx * dx + dy * dy))

      // Use robot speed to estimate ticks remaining (avoid division by zero)
      const effectiveSpeed = Math.max(robot.speed, 0.1)
      const ticksRemaining = Math.ceil(distanceRemaining / Math.min(POSITION_STEP, effectiveSpeed))
      // Each tick = 2s
      const etaSeconds = ticksRemaining * (TICK_INTERVAL_MS / 1000)

      etas.push({
        robotId: robot.id,
        robotName: robot.name,
        taskId: task.id,
        etaSeconds: Math.round(etaSeconds),
        distanceRemaining,
        progress: task.progress,
        destination: task.deliveryLocation,
      })
    }

    return etas
  }

  // -----------------------------------------------------------------
  // Internal: log / alert helpers
  // -----------------------------------------------------------------

  private addLog(
    level: LogEntry['level'],
    source: string,
    robotId: string | null,
    taskId: string | null,
    message: string,
    metadata?: Record<string, unknown>
  ): void {
    const entry: LogEntry = {
      id: generateId('log'),
      timestamp: isoNow(),
      level,
      source,
      robotId,
      taskId,
      message,
      metadata,
    }
    this.logs.unshift(entry)
    if (this.logs.length > 500) {
      this.logs = this.logs.slice(0, 500)
    }
  }

  private createAlert(
    severity: AlertSeverity,
    message: string,
    robotId: string | null,
    robotName: string | null,
    source: string,
    taskId?: string | null,
    details?: string | null
  ): Alert {
    const alert: Alert = {
      id: generateId('alert'),
      severity,
      message,
      robotId,
      robotName,
      taskId: taskId ?? null,
      source,
      acknowledged: false,
      timestamp: isoNow(),
      details: details ?? null,
    }
    this.alerts.unshift(alert)
    if (this.alerts.length > 200) {
      this.alerts = this.alerts.slice(0, 200)
    }
    this.emit(WS_EVENTS.ALERT_NEW, alert)
    return alert
  }

  private emit(event: string, data: unknown): void {
    for (const cb of this.callbacks) {
      try {
        cb(event, data)
      } catch (err) {
        logger.error(`SimulationService callback error for "${event}":`, err)
      }
    }
  }

  // -----------------------------------------------------------------
  // Inter-Robot Messaging
  // -----------------------------------------------------------------

  private tickRobotMessages(): void {
    const allRobots = Array.from(this.robots.values())
    if (allRobots.length < 2) return

    type RobotMsgType = 'corridor_clear' | 'path_blocked' | 'assistance_request' | 'task_handoff' | 'status_update' | 'warning'

    const candidates: Array<{ from: Robot; to: Robot; message: string; type: RobotMsgType }> = []

    // Check for robots near each other (distance < 5)
    for (let i = 0; i < allRobots.length; i++) {
      for (let j = i + 1; j < allRobots.length; j++) {
        const r1 = allRobots[i]
        const r2 = allRobots[j]
        const distance = getDistance(r1.position, r2.position)
        if (distance < 5) {
          candidates.push({
            from: r1,
            to: r2,
            message: `Corridor ${r1.location} clear, proceed at ${round2(r1.speed)} m/s`,
            type: 'corridor_clear',
          })
        }
      }
    }

    // Robot just completed a task near another robot
    for (const robot of allRobots) {
      if (robot.status === 'idle' && robot.totalTasksCompleted > 0) {
        const others = allRobots.filter(r => r.id !== robot.id && r.status === 'active')
        for (const other of others) {
          if (getDistance(robot.position, other.position) < 10) {
            candidates.push({
              from: robot,
              to: other,
              message: `Task complete at ${robot.location}, area available`,
              type: 'task_handoff',
            })
          }
        }
      }
    }

    // Low battery robot requesting coverage
    for (const robot of allRobots) {
      if (robot.battery < 25 && robot.status !== 'charging') {
        const others = allRobots.filter(r => r.id !== robot.id && r.status === 'idle')
        for (const other of others) {
          candidates.push({
            from: robot,
            to: other,
            message: `Battery low (${Math.round(robot.battery)}%), requesting coverage for ${robot.location}`,
            type: 'assistance_request',
          })
        }
      }
    }

    // Emergency mode warnings
    if (this.emergencyMode) {
      for (const robot of allRobots) {
        if (robot.status === 'active') {
          const others = allRobots.filter(r => r.id !== robot.id)
          if (others.length > 0) {
            const other = pickRandom(others)
            candidates.push({
              from: robot,
              to: other,
              message: 'Rerouting to Emergency Ward, yield right of way',
              type: 'warning',
            })
          }
        }
      }
    }

    // Status updates for active robots
    for (const robot of allRobots) {
      if (robot.status === 'active' && robot.currentTask) {
        const task = this.tasks.get(robot.currentTask)
        if (task) {
          const others = allRobots.filter(r => r.id !== robot.id)
          if (others.length > 0) {
            const other = pickRandom(others)
            candidates.push({
              from: robot,
              to: other,
              message: `Arrived at ${robot.location}, beginning ${task.type === 'medication' ? 'pickup' : task.type === 'lab_sample' ? 'collection' : 'delivery'}`,
              type: 'status_update',
            })
          }
        }
      }
    }

    // Path blocked scenarios for active robots
    for (const robot of allRobots) {
      if (robot.status === 'active' && robot.speed < 0.2) {
        const others = allRobots.filter(r => r.id !== robot.id)
        if (others.length > 0) {
          const other = pickRandom(others)
          candidates.push({
            from: robot,
            to: other,
            message: `Path partially blocked near ${robot.location}, reducing speed`,
            type: 'path_blocked',
          })
        }
      }
    }

    // Pick one message (not spammy)
    if (candidates.length === 0) return
    const chosen = pickRandom(candidates)

    const msg = {
      id: generateId('rmsg'),
      fromRobotId: chosen.from.id,
      fromRobotName: chosen.from.name,
      toRobotId: chosen.to.id,
      toRobotName: chosen.to.name,
      message: chosen.message,
      type: chosen.type,
      timestamp: isoNow(),
    }

    this.robotMessageBuffer.push(msg)
    // Ring buffer: keep max 50
    if (this.robotMessageBuffer.length > 50) {
      this.robotMessageBuffer.splice(0, this.robotMessageBuffer.length - 50)
    }

    this.emit(WS_EVENTS.ROBOT_MESSAGE, msg)
  }

  getRobotMessages(): Array<{
    id: string
    fromRobotId: string
    fromRobotName: string
    toRobotId: string
    toRobotName: string
    message: string
    type: 'corridor_clear' | 'path_blocked' | 'assistance_request' | 'task_handoff' | 'status_update' | 'warning'
    timestamp: string
  }> {
    return [...this.robotMessageBuffer]
  }

  // =================================================================
  //  PUBLIC API
  // =================================================================

  // -- Robots -------------------------------------------------------

  getRobots(): Robot[] {
    return Array.from(this.robots.values())
  }

  getRobot(id: string): Robot | undefined {
    return this.robots.get(id)
  }

  getRobotFloor(robotId: string): number {
    return this.robotFloors.get(robotId) || 1
  }

  /**
   * Manual override — used by the robots controller for emergency stop,
   * send-to-charge, and other direct commands.
   */
  updateRobot(id: string, update: Partial<Robot>): Robot | undefined {
    const robot = this.robots.get(id)
    if (!robot) return undefined

    // If we're setting status to charging, handle charging logic
    if (update.status === 'charging' && robot.status !== 'charging') {
      // Clean up any destination tracking
      this.taskDestinations.delete(robot.id)
    }

    Object.assign(robot, update)
    robot.lastSeen = isoNow()

    this.emit(WS_EVENTS.ROBOT_UPDATE, { id: robot.id, ...update })
    return robot
  }

  // -- Tasks --------------------------------------------------------

  getTasks(filters?: TaskFilters): Task[] {
    let result = Array.from(this.tasks.values())

    if (filters) {
      if (filters.status) {
        result = result.filter((t) => t.status === filters.status)
      }
      if (filters.type) {
        result = result.filter((t) => t.type === filters.type)
      }
      if (filters.priority) {
        result = result.filter((t) => t.priority === filters.priority)
      }
      if (filters.robotId) {
        result = result.filter((t) => t.assignedRobot === filters.robotId)
      }
      if (filters.search) {
        const q = filters.search.toLowerCase()
        result = result.filter(
          (t) =>
            t.id.toLowerCase().includes(q) ||
            t.type.toLowerCase().includes(q) ||
            t.pickupLocation.toLowerCase().includes(q) ||
            t.deliveryLocation.toLowerCase().includes(q) ||
            (t.assignedRobotName &&
              t.assignedRobotName.toLowerCase().includes(q))
        )
      }
      if (filters.dateFrom) {
        const from = new Date(filters.dateFrom).getTime()
        result = result.filter(
          (t) => new Date(t.createdAt).getTime() >= from
        )
      }
      if (filters.dateTo) {
        const to = new Date(filters.dateTo).getTime()
        result = result.filter((t) => new Date(t.createdAt).getTime() <= to)
      }
    }

    // Sort: in_progress/assigned/pending first, then by priority, then newest
    const priorityOrder: Record<TaskPriority, number> = {
      urgent: 0,
      high: 1,
      medium: 2,
      low: 3,
    }
    const statusOrder: Record<TaskStatus, number> = {
      in_progress: 0,
      assigned: 1,
      pending: 2,
      completed: 3,
      failed: 4,
      cancelled: 5,
    }

    result.sort((a, b) => {
      const s = statusOrder[a.status] - statusOrder[b.status]
      if (s !== 0) return s
      const p = priorityOrder[a.priority] - priorityOrder[b.priority]
      if (p !== 0) return p
      return (
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )
    })

    if (filters?.offset) {
      result = result.slice(filters.offset)
    }
    if (filters?.limit) {
      result = result.slice(0, filters.limit)
    }

    return result
  }

  getTask(id: string): Task | undefined {
    return this.tasks.get(id)
  }

  getTaskReplay(taskId: string): {
    task: Task
    positions: { timestamp: string; position: Position; battery: number; speed: number }[]
  } | null {
    const task = this.tasks.get(taskId)
    if (!task) return null

    const positions = this.taskPositionHistory.get(taskId) || []
    return { task, positions }
  }

  createTask(payload: CreateTaskPayload): Task {
    const task = this.buildTask({
      id: generateId('task'),
      type: payload.type,
      status: 'pending',
      priority: payload.priority,
      pickupLocation: payload.pickupLocation,
      deliveryLocation: payload.deliveryLocation,
      deadline: payload.deadline || null,
      specialInstructions: payload.specialInstructions || '',
      createdBy: 'Operator',
    })

    this.tasks.set(task.id, task)
    this.addLog(
      'INFO',
      'task-manager',
      null,
      task.id,
      `New task created: ${TASK_TYPE_LABELS[task.type]} from ${task.pickupLocation} to ${task.deliveryLocation}`
    )
    this.emit(WS_EVENTS.TASK_CREATED, task)

    // If a specific robot was requested, try to assign directly
    if (payload.assignedRobot) {
      const robot = this.robots.get(payload.assignedRobot)
      if (robot && (robot.status === 'idle' || robot.status === 'active')) {
        this.assignTaskToRobot(task, robot)
      }
    } else {
      // Auto-assign via scoring
      const best = this.findBestRobot(task)
      if (best) {
        this.assignTaskToRobot(task, best)
      }
    }

    logger.info(
      `Task created: ${task.id} (${task.type}) - ${task.pickupLocation} -> ${task.deliveryLocation}`
    )
    return task
  }

  cancelTask(id: string): Task | undefined {
    const task = this.tasks.get(id)
    if (!task) return undefined
    if (task.status === 'completed' || task.status === 'cancelled')
      return undefined

    const previousStatus = task.status
    task.status = 'cancelled'
    task.completedAt = isoNow()

    // Free the assigned robot
    if (task.assignedRobot) {
      const robot = this.robots.get(task.assignedRobot)
      if (robot && robot.currentTask === task.id) {
        robot.status = 'idle'
        robot.speed = 0
        robot.currentTask = null
        robot.currentTaskName = null
        this.taskDestinations.delete(robot.id)

        // Check for other queued tasks
        this.activateNextTaskForRobot(robot)

        this.emit(WS_EVENTS.ROBOT_UPDATE, {
          id: robot.id,
          status: robot.status,
          currentTask: robot.currentTask,
        })
      }
    }

    this.addLog(
      'WARN',
      'task-manager',
      task.assignedRobot,
      task.id,
      `Task cancelled (was ${previousStatus}): ${TASK_TYPE_LABELS[task.type]}`
    )
    this.emit(WS_EVENTS.TASK_UPDATE, task)

    logger.info(`Task cancelled: ${task.id}`)
    return task
  }

  // -- Alerts -------------------------------------------------------

  getAlerts(filters?: AlertFilters): Alert[] {
    let result = [...this.alerts]

    if (filters) {
      if (filters.severity) {
        result = result.filter((a) => a.severity === filters.severity)
      }
      if (filters.robotId) {
        result = result.filter((a) => a.robotId === filters.robotId)
      }
      if (filters.acknowledged !== undefined) {
        result = result.filter(
          (a) => a.acknowledged === filters.acknowledged
        )
      }
      if (filters.search) {
        const q = filters.search.toLowerCase()
        result = result.filter(
          (a) =>
            a.message.toLowerCase().includes(q) ||
            a.source.toLowerCase().includes(q) ||
            (a.robotName && a.robotName.toLowerCase().includes(q))
        )
      }
    }

    if (filters?.offset) {
      result = result.slice(filters.offset)
    }
    if (filters?.limit) {
      result = result.slice(0, filters.limit)
    }

    return result
  }

  acknowledgeAlert(id: string): Alert {
    const alert = this.alerts.find((a) => a.id === id)
    if (!alert) {
      throw new Error(`Alert not found: ${id}`)
    }
    alert.acknowledged = true
    this.addLog(
      'INFO',
      'alert-manager',
      alert.robotId,
      alert.taskId,
      `Alert acknowledged: ${alert.message}`
    )
    return alert
  }

  acknowledgeAllAlerts(): number {
    let count = 0
    for (const alert of this.alerts) {
      if (!alert.acknowledged) {
        alert.acknowledged = true
        count++
      }
    }
    if (count > 0) {
      this.addLog(
        'INFO',
        'alert-manager',
        null,
        null,
        `Bulk acknowledged ${count} alerts`
      )
    }
    return count
  }

  // -- Logs ---------------------------------------------------------

  getLogs(filters?: LogFilters): LogEntry[] {
    let result = [...this.logs]

    if (filters) {
      if (filters.level) {
        const lvl = filters.level.toUpperCase()
        result = result.filter((l) => l.level === lvl)
      }
      if (filters.robotId) {
        result = result.filter((l) => l.robotId === filters.robotId)
      }
      if (filters.taskId) {
        result = result.filter((l) => l.taskId === filters.taskId)
      }
      if (filters.source) {
        result = result.filter((l) => l.source === filters.source)
      }
      if (filters.search) {
        const q = filters.search.toLowerCase()
        result = result.filter(
          (l) =>
            l.message.toLowerCase().includes(q) ||
            l.source.toLowerCase().includes(q)
        )
      }
      if (filters.dateFrom) {
        const from = new Date(filters.dateFrom).getTime()
        result = result.filter(
          (l) => new Date(l.timestamp).getTime() >= from
        )
      }
      if (filters.dateTo) {
        const to = new Date(filters.dateTo).getTime()
        result = result.filter(
          (l) => new Date(l.timestamp).getTime() <= to
        )
      }
    }

    if (filters?.offset) {
      result = result.slice(filters.offset)
    }
    if (filters?.limit) {
      result = result.slice(0, filters.limit)
    }

    return result
  }

  // -- Analytics / KPIs ---------------------------------------------

  getKPIs(): KPIData {
    const now = Date.now()
    const oneDayAgo = now - 24 * 3_600_000

    const allTasks = Array.from(this.tasks.values())
    const completedToday = allTasks.filter(
      (t) =>
        t.status === 'completed' &&
        t.completedAt &&
        new Date(t.completedAt).getTime() > oneDayAgo
    )
    const failedToday = allTasks.filter(
      (t) =>
        t.status === 'failed' &&
        t.completedAt &&
        new Date(t.completedAt).getTime() > oneDayAgo
    )

    const deliveriesToday = completedToday.length

    const avgDeliveryTime =
      completedToday.length > 0
        ? round2(
            completedToday.reduce(
              (sum, t) => sum + (t.actualTime || t.estimatedTime || 180),
              0
            ) /
              completedToday.length /
              60
          )
        : 0

    const totalAttempted = deliveriesToday + failedToday.length
    const successRate =
      totalAttempted > 0
        ? round2((deliveriesToday / totalAttempted) * 100)
        : 100

    const robots = this.getRobots()
    const activeCount = robots.filter((r) => r.status === 'active').length
    const fleetUtilization = round2((activeCount / robots.length) * 100)

    const costSavings = round2(deliveriesToday * 12.5)

    // Peak hour
    const hourCounts: Record<number, number> = {}
    for (const t of completedToday) {
      if (t.completedAt) {
        const h = new Date(t.completedAt).getHours()
        hourCounts[h] = (hourCounts[h] || 0) + 1
      }
    }
    let peakHour = new Date().getHours()
    let peakCount = 0
    for (const [h, count] of Object.entries(hourCounts)) {
      if (count > peakCount) {
        peakCount = count
        peakHour = parseInt(h, 10)
      }
    }

    return {
      deliveriesToday,
      deliveriesTodayChange: round2(randomBetween(5, 15)),
      avgDeliveryTime,
      avgDeliveryTimeChange: round2(randomBetween(-10, -2)),
      successRate,
      successRateChange: round2(randomBetween(0.5, 2.5)),
      costSavings,
      costSavingsChange: round2(randomBetween(8, 18)),
      fleetUtilization,
      fleetUtilizationChange: round2(randomBetween(-5, 10)),
      peakHour: `${String(peakHour).padStart(2, '0')}:00`,
    }
  }

  getChartData(): ChartData {
    const now = new Date()

    // Completion rate over last 12 intervals (30 min each)
    const completionRate: ChartData['completionRate'] = []
    for (let i = 11; i >= 0; i--) {
      const t = new Date(now.getTime() - i * 30 * 60_000)
      completionRate.push({
        time: `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`,
        value: Math.round(randomBetween(75, 100)),
      })
    }

    // Average delivery time by hour (last 8 hours)
    const avgDeliveryTime: ChartData['avgDeliveryTime'] = []
    for (let i = 7; i >= 0; i--) {
      const h = new Date(now.getTime() - i * 3_600_000)
      avgDeliveryTime.push({
        hour: `${String(h.getHours()).padStart(2, '0')}:00`,
        value: round2(randomBetween(2.5, 5.5)),
      })
    }

    // Robot utilization over last 12 intervals
    const robotUtilization: ChartData['robotUtilization'] = []
    for (let i = 11; i >= 0; i--) {
      const t = new Date(now.getTime() - i * 30 * 60_000)
      const active = randomInt(1, 3)
      const idle = randomInt(0, 3 - active)
      const charging = 3 - active - idle
      robotUtilization.push({
        time: `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`,
        active,
        idle,
        charging,
        offline: 0,
      })
    }

    // Task distribution by type (from actual data)
    const allTasks = Array.from(this.tasks.values())
    const typeColors: Record<TaskType, string> = {
      medication: '#3b82f6',
      lab_sample: '#10b981',
      supplies: '#f59e0b',
      equipment: '#8b5cf6',
    }
    const taskDistribution: ChartData['taskDistribution'] = TASK_TYPES.map(
      (type) => ({
        name: TASK_TYPE_LABELS[type],
        value: allTasks.filter((t) => t.type === type).length,
        color: typeColors[type],
      })
    )

    return { completionRate, avgDeliveryTime, robotUtilization, taskDistribution }
  }

  // -- Coordination Log ---------------------------------------------

  getCoordinationLog(): CoordinationDecision[] {
    return geminiAI.generateCoordinationLog()
  }

  // -- Event subscription -------------------------------------------

  onUpdate(callback: SimulationCallback): void {
    this.callbacks.push(callback)
  }

  removeCallback(callback: SimulationCallback): void {
    const idx = this.callbacks.indexOf(callback)
    if (idx !== -1) this.callbacks.splice(idx, 1)
  }

  // -- Leaderboard --------------------------------------------------

  getLeaderboard(): Array<{
    rank: number
    robotId: string
    robotName: string
    score: number
    tasksCompleted: number
    successRate: number
    avgTime: number
    batteryEfficiency: number
    status: string
  }> {
    const robots = this.getRobots()
    const allTasks = Array.from(this.tasks.values())

    const scored = robots.map(robot => {
      const robotTasks = allTasks.filter(t => t.assignedRobot === robot.id && t.status === 'completed')
      const avgTime = robotTasks.length > 0
        ? robotTasks.reduce((s, t) => s + (t.actualTime || t.estimatedTime || 180), 0) / robotTasks.length / 60
        : 5
      const uptimeScore = robot.status !== 'error' && robot.status !== 'offline' ? 100 : 0

      // Weighted score: tasks 30%, success 25%, speed 20%, uptime 15%, battery 10%
      const score = Math.round(
        (Math.min(robot.totalTasksCompleted / 10, 100) * 0.30) +
        (robot.successRate * 0.25) +
        (Math.max(0, 100 - avgTime * 10) * 0.20) +
        (uptimeScore * 0.15) +
        (robot.battery * 0.10)
      )

      return {
        robotId: robot.id,
        robotName: robot.name,
        score,
        tasksCompleted: robot.totalTasksCompleted,
        successRate: robot.successRate,
        avgTime: Math.round(avgTime * 10) / 10,
        batteryEfficiency: robot.battery,
        status: robot.status,
      }
    })

    scored.sort((a, b) => b.score - a.score)
    return scored.map((entry, i) => ({ ...entry, rank: i + 1 }))
  }

  // -- State introspection ------------------------------------------

  getState() {
    return {
      robots: this.getRobots(),
      tasks: this.getTasks(),
      alerts: this.getAlerts(),
      logs: this.getLogs({ limit: 50 }),
      isRunning: this.isRunning,
      tickCount: this.tickCount,
      startedAt: this.startedAt,
    }
  }

  getTaskCount() {
    const tasks = Array.from(this.tasks.values())
    return {
      total: tasks.length,
      pending: tasks.filter((t) => t.status === 'pending').length,
      inProgress: tasks.filter(
        (t) => t.status === 'in_progress' || t.status === 'assigned'
      ).length,
      completed: tasks.filter((t) => t.status === 'completed').length,
      failed: tasks.filter((t) => t.status === 'failed').length,
      cancelled: tasks.filter((t) => t.status === 'cancelled').length,
    }
  }

  getAnomalies(): Array<{
    id: string
    type: string
    severity: string
    title: string
    description: string
    robotId: string | null
    detectedAt: string
    confidence: number
  }> {
    return [...this.detectedAnomalies]
  }

  // -----------------------------------------------------------------
  // Scheduled / Recurring Tasks
  // -----------------------------------------------------------------

  private initScheduledTasks(): void {
    this.scheduledTasks = [
      {
        id: generateId('sched'),
        name: 'Morning Medication Round',
        taskType: 'medication',
        pickupLocation: 'Pharmacy',
        deliveryLocation: 'Room 101',
        priority: 'high',
        intervalTicks: 7200, // ~4 hours at 2s ticks
        nextRunTick: 7200,
        enabled: false,
        createdAt: isoNow(),
      },
      {
        id: generateId('sched'),
        name: 'Lab Sample Collection',
        taskType: 'lab_sample',
        pickupLocation: 'Room 105',
        deliveryLocation: 'Laboratory',
        priority: 'medium',
        intervalTicks: 3600, // ~2 hours at 2s ticks
        nextRunTick: 3600,
        enabled: false,
        createdAt: isoNow(),
      },
    ]
  }

  addScheduledTask(schedule: {
    name: string
    taskType: TaskType
    pickupLocation: string
    deliveryLocation: string
    priority: TaskPriority
    intervalTicks: number
  }): { id: string; name: string; taskType: TaskType; pickupLocation: string; deliveryLocation: string; priority: TaskPriority; intervalTicks: number; nextRunTick: number; enabled: boolean; createdAt: string } {
    const entry = {
      id: generateId('sched'),
      name: schedule.name,
      taskType: schedule.taskType,
      pickupLocation: schedule.pickupLocation,
      deliveryLocation: schedule.deliveryLocation,
      priority: schedule.priority,
      intervalTicks: schedule.intervalTicks,
      nextRunTick: this.tickCount + schedule.intervalTicks,
      enabled: true,
      createdAt: isoNow(),
    }
    this.scheduledTasks.push(entry)
    logger.info(`Scheduled task added: ${entry.name} (every ${entry.intervalTicks} ticks)`)
    return entry
  }

  removeScheduledTask(id: string): boolean {
    const idx = this.scheduledTasks.findIndex((s) => s.id === id)
    if (idx === -1) return false
    this.scheduledTasks.splice(idx, 1)
    logger.info(`Scheduled task removed: ${id}`)
    return true
  }

  getScheduledTasks(): Array<{
    id: string
    name: string
    taskType: TaskType
    pickupLocation: string
    deliveryLocation: string
    priority: TaskPriority
    intervalTicks: number
    nextRunTick: number
    enabled: boolean
    createdAt: string
  }> {
    return [...this.scheduledTasks]
  }

  toggleScheduledTask(id: string): boolean {
    const schedule = this.scheduledTasks.find((s) => s.id === id)
    if (!schedule) return false
    schedule.enabled = !schedule.enabled
    if (schedule.enabled) {
      schedule.nextRunTick = this.tickCount + schedule.intervalTicks
    }
    logger.info(`Scheduled task ${id} toggled to ${schedule.enabled ? 'enabled' : 'disabled'}`)
    return true
  }

  private tickScheduledTasks(): void {
    for (const schedule of this.scheduledTasks) {
      if (!schedule.enabled) continue
      if (this.tickCount >= schedule.nextRunTick) {
        this.createTask({
          type: schedule.taskType,
          priority: schedule.priority,
          pickupLocation: schedule.pickupLocation,
          deliveryLocation: schedule.deliveryLocation,
          specialInstructions: `Auto-created by schedule: ${schedule.name}`,
        })
        schedule.nextRunTick = this.tickCount + schedule.intervalTicks
        this.addLog('INFO', 'scheduler', null, null, `Scheduled task fired: ${schedule.name}`)
      }
    }
  }

  // -----------------------------------------------------------------
  // Maintenance Scheduler
  // -----------------------------------------------------------------

  private initMaintenanceRecords(): void {
    for (const robot of this.robots.values()) {
      this.maintenanceRecords.set(robot.id, {
        lastServiceTick: 0,
        serviceDueEveryTicks: 500,
        lastServiceDate: isoNow(),
        nextServiceDate: new Date(Date.now() + 500 * TICK_INTERVAL_MS).toISOString(),
        history: [
          {
            date: isoMinutesAgo(1440),
            type: 'Routine Inspection',
            notes: 'All systems nominal. Wheels and sensors checked.',
          },
        ],
      })
    }
  }

  getMaintenanceSchedule(): Array<{
    robotId: string
    robotName: string
    lastServiceTick: number
    serviceDueEveryTicks: number
    lastServiceDate: string
    nextServiceDate: string
    ticksSinceService: number
    ticksUntilDue: number
    status: 'ok' | 'due_soon' | 'overdue'
    history: Array<{ date: string; type: string; notes: string }>
  }> {
    const result: Array<{
      robotId: string
      robotName: string
      lastServiceTick: number
      serviceDueEveryTicks: number
      lastServiceDate: string
      nextServiceDate: string
      ticksSinceService: number
      ticksUntilDue: number
      status: 'ok' | 'due_soon' | 'overdue'
      history: Array<{ date: string; type: string; notes: string }>
    }> = []

    for (const robot of this.robots.values()) {
      const record = this.maintenanceRecords.get(robot.id)
      if (!record) continue

      const ticksSinceService = this.tickCount - record.lastServiceTick
      const ticksUntilDue = record.serviceDueEveryTicks - ticksSinceService

      let status: 'ok' | 'due_soon' | 'overdue' = 'ok'
      if (ticksUntilDue <= 0) {
        status = 'overdue'
      } else if (ticksUntilDue <= 100) {
        status = 'due_soon'
      }

      result.push({
        robotId: robot.id,
        robotName: robot.name,
        lastServiceTick: record.lastServiceTick,
        serviceDueEveryTicks: record.serviceDueEveryTicks,
        lastServiceDate: record.lastServiceDate,
        nextServiceDate: record.nextServiceDate,
        ticksSinceService,
        ticksUntilDue,
        status,
        history: [...record.history],
      })
    }

    return result
  }

  performMaintenance(robotId: string): boolean {
    const record = this.maintenanceRecords.get(robotId)
    if (!record) return false

    const robot = this.robots.get(robotId)
    const robotName = robot ? robot.name : robotId

    record.lastServiceTick = this.tickCount
    record.lastServiceDate = isoNow()
    record.nextServiceDate = new Date(Date.now() + record.serviceDueEveryTicks * TICK_INTERVAL_MS).toISOString()
    record.history.unshift({
      date: isoNow(),
      type: 'Scheduled Maintenance',
      notes: `Routine maintenance performed at tick ${this.tickCount}.`,
    })

    if (record.history.length > 20) {
      record.history = record.history.slice(0, 20)
    }

    this.addLog('INFO', 'maintenance-scheduler', robotId, null, `Maintenance performed on ${robotName}`)
    logger.info(`Maintenance performed on robot ${robotId} at tick ${this.tickCount}`)
    return true
  }

  // -----------------------------------------------------------------
  // Route Optimizer
  // -----------------------------------------------------------------

  calculateRoute(
    fromLocation: string,
    toLocation: string,
    floor: number
  ): Array<{
    name: string
    waypoints: Array<{ x: number; y: number }>
    distance: number
    estimatedTime: number
    congestionLevel: 'low' | 'medium' | 'high'
  }> {
    const fromPos = getLocationPosition(fromLocation)
    const toPos = getLocationPosition(toLocation)
    const dx = toPos.x - fromPos.x
    const dy = toPos.y - fromPos.y
    const directDist = round2(Math.sqrt(dx * dx + dy * dy))

    const routes: Array<{
      name: string
      waypoints: Array<{ x: number; y: number }>
      distance: number
      estimatedTime: number
      congestionLevel: 'low' | 'medium' | 'high'
    }> = []

    // Helper: count robots near a set of waypoints
    const robotPositions = this.getRobots().map((r) => r.position)
    const countCongestion = (waypoints: Array<{ x: number; y: number }>): number => {
      let nearbyCount = 0
      for (const wp of waypoints) {
        for (const rp of robotPositions) {
          const dist = Math.sqrt((rp.x - wp.x) ** 2 + (rp.y - wp.y) ** 2)
          if (dist < 5) nearbyCount++
        }
      }
      return nearbyCount
    }

    const toCongestionLevel = (count: number): 'low' | 'medium' | 'high' => {
      if (count >= 3) return 'high'
      if (count >= 1) return 'medium'
      return 'low'
    }

    // Route 1: Direct
    const directWaypoints = [
      { x: round2(fromPos.x), y: round2(fromPos.y) },
      { x: round2(toPos.x), y: round2(toPos.y) },
    ]
    const directCongestion = countCongestion(directWaypoints)
    const directCongestionFactor = directCongestion >= 3 ? 1.5 : directCongestion >= 1 ? 1.2 : 1
    routes.push({
      name: 'Direct',
      waypoints: directWaypoints,
      distance: directDist,
      estimatedTime: Math.round((directDist / 0.4) * directCongestionFactor),
      congestionLevel: toCongestionLevel(directCongestion),
    })

    // Route 2: Via Corridor A (y=15)
    const corridorAMidpoint = { x: round2((fromPos.x + toPos.x) / 2), y: 15 }
    const corridorAWaypoints = [
      { x: round2(fromPos.x), y: round2(fromPos.y) },
      { x: round2(fromPos.x), y: 15 },
      corridorAMidpoint,
      { x: round2(toPos.x), y: 15 },
      { x: round2(toPos.x), y: round2(toPos.y) },
    ]
    const corridorADist = round2(
      Math.abs(fromPos.y - 15) + Math.abs(toPos.x - fromPos.x) + Math.abs(toPos.y - 15)
    )
    const corridorACongestion = countCongestion(corridorAWaypoints)
    const corridorACongestionFactor = corridorACongestion >= 3 ? 1.5 : corridorACongestion >= 1 ? 1.2 : 1
    routes.push({
      name: 'Via Corridor A',
      waypoints: corridorAWaypoints,
      distance: corridorADist,
      estimatedTime: Math.round((corridorADist / 0.4) * corridorACongestionFactor),
      congestionLevel: toCongestionLevel(corridorACongestion),
    })

    // Route 3: Via Elevator (cross-floor or long distance)
    if (floor !== 1 || directDist > 25) {
      const elevatorPos = { x: 15, y: 15 }
      const elevatorWaypoints = [
        { x: round2(fromPos.x), y: round2(fromPos.y) },
        elevatorPos,
        { x: round2(toPos.x), y: round2(toPos.y) },
      ]
      const elevatorDist = round2(
        Math.sqrt((fromPos.x - elevatorPos.x) ** 2 + (fromPos.y - elevatorPos.y) ** 2) +
        Math.sqrt((toPos.x - elevatorPos.x) ** 2 + (toPos.y - elevatorPos.y) ** 2) +
        5 // elevator transit penalty
      )
      const elevatorCongestion = countCongestion(elevatorWaypoints)
      const elevatorCongestionFactor = elevatorCongestion >= 3 ? 1.5 : elevatorCongestion >= 1 ? 1.2 : 1
      routes.push({
        name: 'Via Elevator',
        waypoints: elevatorWaypoints,
        distance: elevatorDist,
        estimatedTime: Math.round((elevatorDist / 0.4) * elevatorCongestionFactor + 15), // +15s for elevator wait
        congestionLevel: toCongestionLevel(elevatorCongestion),
      })
    }

    routes.sort((a, b) => a.estimatedTime - b.estimatedTime)
    return routes
  }

  getRouteOptions(robotId: string): Array<{
    name: string
    waypoints: Array<{ x: number; y: number }>
    distance: number
    estimatedTime: number
    congestionLevel: 'low' | 'medium' | 'high'
  }> | null {
    const robot = this.robots.get(robotId)
    if (!robot || !robot.currentTask) return null

    const task = this.tasks.get(robot.currentTask)
    if (!task || task.status !== 'in_progress') return null

    const floor = this.robotFloors.get(robotId) || 1
    return this.calculateRoute(robot.location, task.deliveryLocation, floor)
  }

  // -----------------------------------------------------------------
  // Battery Life Predictions
  // -----------------------------------------------------------------

  getBatteryPredictions(): Array<{
    robotId: string
    robotName: string
    currentBattery: number
    drainRatePerMin: number
    minutesUntilEmpty: number
    minutesUntilChargeNeeded: number
    riskLevel: 'critical' | 'warning' | 'ok'
    recommendation: string
  }> {
    const predictions: Array<{
      robotId: string
      robotName: string
      currentBattery: number
      drainRatePerMin: number
      minutesUntilEmpty: number
      minutesUntilChargeNeeded: number
      riskLevel: 'critical' | 'warning' | 'ok'
      recommendation: string
    }> = []

    for (const robot of this.robots.values()) {
      const history = this.batteryHistory.get(robot.id) || []

      // Calculate drain rate from battery history
      let drainRatePerMin = 0
      if (history.length >= 2) {
        const oldest = history[0]
        const newest = history[history.length - 1]
        const drainPerReading = (oldest - newest) / (history.length - 1)
        // Each reading is ~10 ticks apart, each tick is TICK_INTERVAL_MS (2000ms)
        const minutesPerReading = (10 * TICK_INTERVAL_MS) / 60_000
        drainRatePerMin = minutesPerReading > 0 ? round2(drainPerReading / minutesPerReading) : 0
      } else {
        // Default estimate based on status
        if (robot.status === 'active') drainRatePerMin = round2(BATTERY_DRAIN_PER_TICK * 60_000 / TICK_INTERVAL_MS)
        else if (robot.status === 'charging') drainRatePerMin = round2(-BATTERY_CHARGE_PER_TICK * 60_000 / TICK_INTERVAL_MS)
        else drainRatePerMin = 0
      }

      // If charging, drain rate is negative (gaining battery)
      if (robot.status === 'charging') {
        drainRatePerMin = Math.min(drainRatePerMin, 0)
      }

      // Clamp for display
      const effectiveDrain = Math.max(drainRatePerMin, 0.01)

      const minutesUntilEmpty = drainRatePerMin > 0
        ? Math.round(robot.battery / drainRatePerMin)
        : 9999

      const chargeThreshold = 20
      const minutesUntilChargeNeeded = drainRatePerMin > 0
        ? Math.max(0, Math.round((robot.battery - chargeThreshold) / drainRatePerMin))
        : 9999

      let riskLevel: 'critical' | 'warning' | 'ok'
      if (minutesUntilChargeNeeded < 10) riskLevel = 'critical'
      else if (minutesUntilChargeNeeded < 30) riskLevel = 'warning'
      else riskLevel = 'ok'

      // If charging, always OK
      if (robot.status === 'charging') {
        riskLevel = 'ok'
      }

      let recommendation: string
      if (robot.status === 'charging') {
        const ticksToFull = Math.ceil((BATTERY_FULL_THRESHOLD - robot.battery) / BATTERY_CHARGE_PER_TICK)
        const minutesToFull = Math.round(ticksToFull * (TICK_INTERVAL_MS / 60_000))
        recommendation = `Currently charging. Estimated full in ~${minutesToFull} min.`
      } else if (riskLevel === 'critical') {
        recommendation = 'Send to charging station immediately to avoid task interruption.'
      } else if (riskLevel === 'warning') {
        recommendation = 'Schedule charging after current task completes.'
      } else if (robot.status === 'idle') {
        recommendation = robot.battery < 50
          ? 'Consider charging while idle to maximize availability.'
          : 'Battery healthy. Ready for task assignment.'
      } else {
        recommendation = 'Battery levels nominal. Continue normal operations.'
      }

      predictions.push({
        robotId: robot.id,
        robotName: robot.name,
        currentBattery: round2(robot.battery),
        drainRatePerMin: round2(Math.abs(drainRatePerMin)),
        minutesUntilEmpty: Math.min(minutesUntilEmpty, 9999),
        minutesUntilChargeNeeded: Math.min(minutesUntilChargeNeeded, 9999),
        riskLevel,
        recommendation,
      })
    }

    // Sort by risk level: critical first, then warning, then ok
    const riskOrder: Record<string, number> = { critical: 0, warning: 1, ok: 2 }
    predictions.sort((a, b) => (riskOrder[a.riskLevel] ?? 3) - (riskOrder[b.riskLevel] ?? 3))

    return predictions
  }

  // -----------------------------------------------------------------
  // Task Comments / Thread
  // -----------------------------------------------------------------

  addTaskComment(taskId: string, comment: { author: string; authorRole: string; content: string }): {
    id: string; taskId: string; author: string; authorRole: string; content: string; createdAt: string
  } | null {
    const task = this.tasks.get(taskId)
    if (!task) return null

    if (!this.taskComments.has(taskId)) {
      this.taskComments.set(taskId, [])
    }

    const comments = this.taskComments.get(taskId)!

    // Max 20 comments per task
    if (comments.length >= 20) {
      comments.shift()
    }

    const entry = {
      id: `cmt-${uuidv4().slice(0, 8)}`,
      taskId,
      author: comment.author,
      authorRole: comment.authorRole,
      content: comment.content,
      createdAt: new Date().toISOString(),
    }

    comments.push(entry)
    logger.info(`Comment added to task ${taskId} by ${comment.author}`)
    return entry
  }

  getTaskComments(taskId: string): Array<{
    id: string; taskId: string; author: string; authorRole: string; content: string; createdAt: string
  }> {
    return [...(this.taskComments.get(taskId) ?? [])]
  }

  deleteTaskComment(taskId: string, commentId: string): boolean {
    const comments = this.taskComments.get(taskId)
    if (!comments) return false

    const idx = comments.findIndex((c) => c.id === commentId)
    if (idx === -1) return false

    comments.splice(idx, 1)
    logger.info(`Comment ${commentId} deleted from task ${taskId}`)
    return true
  }

  // ---------------------------------------------------------------------------
  // Timeline Comparison — mock comparison data for two time periods
  // ---------------------------------------------------------------------------

  getTimelineComparison(period1: string, period2: string): {
    period1: { label: string; tasksCompleted: number; avgDeliveryTime: number; successRate: number; fleetUtilization: number; alertsCount: number; avgBattery: number }
    period2: { label: string; tasksCompleted: number; avgDeliveryTime: number; successRate: number; fleetUtilization: number; alertsCount: number; avgBattery: number }
    changes: Array<{ metric: string; value: number; direction: 'up' | 'down' | 'neutral' }>
  } {
    const kpis = this.getKPIs()
    const robots = this.getRobots()
    const avgBattery = robots.length > 0
      ? round2(robots.reduce((s, r) => s + r.battery, 0) / robots.length)
      : 0

    const periodLabels: Record<string, string> = {
      last_hour: 'Last Hour',
      last_4h: 'Last 4 Hours',
      last_8h: 'Last 8 Hours',
      last_24h: 'Last 24 Hours',
    }

    const periodMultiplier: Record<string, number> = {
      last_hour: 0.15,
      last_4h: 0.5,
      last_8h: 0.8,
      last_24h: 1.0,
    }

    const mult1 = periodMultiplier[period1] || 1
    const mult2 = periodMultiplier[period2] || 1

    const p1Tasks = Math.round(Math.max(1, kpis.deliveriesToday * mult1 * randomBetween(0.85, 1.15)))
    const p2Tasks = Math.round(Math.max(1, kpis.deliveriesToday * mult2 * randomBetween(0.85, 1.15)))
    const p1AvgTime = round2(Math.max(1, (kpis.avgDeliveryTime || 3.5) * randomBetween(0.9, 1.1)))
    const p2AvgTime = round2(Math.max(1, (kpis.avgDeliveryTime || 3.5) * randomBetween(0.9, 1.1)))
    const p1Success = round2(clamp(kpis.successRate * randomBetween(0.95, 1.02), 0, 100))
    const p2Success = round2(clamp(kpis.successRate * randomBetween(0.95, 1.02), 0, 100))
    const p1Util = round2(clamp(kpis.fleetUtilization * randomBetween(0.85, 1.15), 0, 100))
    const p2Util = round2(clamp(kpis.fleetUtilization * randomBetween(0.85, 1.15), 0, 100))
    const p1Alerts = Math.round(this.alerts.length * mult1 * randomBetween(0.5, 1.5))
    const p2Alerts = Math.round(this.alerts.length * mult2 * randomBetween(0.5, 1.5))
    const p1Battery = round2(clamp(avgBattery * randomBetween(0.9, 1.05), 0, 100))
    const p2Battery = round2(clamp(avgBattery * randomBetween(0.9, 1.05), 0, 100))

    const computeChange = (metricName: string, v1: number, v2: number): { metric: string; value: number; direction: 'up' | 'down' | 'neutral' } => {
      const diff = v1 > 0 ? round2(((v2 - v1) / v1) * 100) : 0
      return {
        metric: metricName,
        value: Math.abs(diff),
        direction: diff > 0.5 ? 'up' : diff < -0.5 ? 'down' : 'neutral',
      }
    }

    return {
      period1: {
        label: periodLabels[period1] || period1,
        tasksCompleted: p1Tasks,
        avgDeliveryTime: p1AvgTime,
        successRate: p1Success,
        fleetUtilization: p1Util,
        alertsCount: p1Alerts,
        avgBattery: p1Battery,
      },
      period2: {
        label: periodLabels[period2] || period2,
        tasksCompleted: p2Tasks,
        avgDeliveryTime: p2AvgTime,
        successRate: p2Success,
        fleetUtilization: p2Util,
        alertsCount: p2Alerts,
        avgBattery: p2Battery,
      },
      changes: [
        computeChange('Tasks Completed', p1Tasks, p2Tasks),
        computeChange('Avg Delivery Time', p1AvgTime, p2AvgTime),
        computeChange('Success Rate', p1Success, p2Success),
        computeChange('Fleet Utilization', p1Util, p2Util),
        computeChange('Alerts', p1Alerts, p2Alerts),
        computeChange('Avg Battery', p1Battery, p2Battery),
      ],
    }
  }

  // ---------------------------------------------------------------------------
  // Energy Metrics — fleet energy consumption and sustainability data
  // ---------------------------------------------------------------------------

  getEnergyMetrics(): {
    totalEnergyKWh: number
    energyPerTask: number
    efficiencyScore: number
    perRobot: Array<{ id: string; name: string; energyKWh: number; tasksCompleted: number; efficiency: number }>
    carbonFootprint: number
    chargingEnergy: number
    peakUsageHour: number
    trend: number[]
  } {
    const robots = this.getRobots()
    const allTasks = Array.from(this.tasks.values())
    const completedTasks = allTasks.filter(t => t.status === 'completed')

    // Simulate runtime: ticks * TICK_INTERVAL_MS in hours
    const runtimeHours = Math.max(0.1, (this.tickCount * TICK_INTERVAL_MS) / 3_600_000)

    // A hospital robot uses ~0.5 kWh per hour of active operation
    const KWH_PER_HOUR_ACTIVE = 0.5
    const KWH_PER_HOUR_IDLE = 0.05
    const CO2_PER_KWH = 0.42

    const perRobot: Array<{ id: string; name: string; energyKWh: number; tasksCompleted: number; efficiency: number }> = []
    let totalEnergyKWh = 0
    let totalChargingEnergy = 0

    for (const robot of robots) {
      const batteryUsed = Math.max(0, 100 - robot.battery)
      const batteryCapacityKWh = 0.5
      const energyFromDrain = (batteryUsed / 100) * batteryCapacityKWh

      let operationalEnergy: number
      if (robot.status === 'active') {
        operationalEnergy = KWH_PER_HOUR_ACTIVE * runtimeHours * randomBetween(0.7, 1.0)
      } else if (robot.status === 'charging') {
        operationalEnergy = KWH_PER_HOUR_IDLE * runtimeHours * randomBetween(0.3, 0.6)
      } else {
        operationalEnergy = KWH_PER_HOUR_IDLE * runtimeHours * randomBetween(0.2, 0.4)
      }

      const robotEnergy = round2(energyFromDrain + operationalEnergy)
      const robotTasks = robot.totalTasksCompleted
      const robotEfficiency = robotTasks > 0 ? round2(robotTasks / Math.max(robotEnergy, 0.01)) : 0

      const chargingE = round2(robot.chargeCycles * batteryCapacityKWh * randomBetween(0.6, 0.9))
      totalChargingEnergy += chargingE

      perRobot.push({
        id: robot.id,
        name: robot.name,
        energyKWh: robotEnergy,
        tasksCompleted: robotTasks,
        efficiency: robotEfficiency,
      })

      totalEnergyKWh += robotEnergy
    }

    totalEnergyKWh = round2(totalEnergyKWh + totalChargingEnergy)
    totalChargingEnergy = round2(totalChargingEnergy)

    const totalCompleted = completedTasks.length
    const energyPerTask = totalCompleted > 0 ? round2(totalEnergyKWh / totalCompleted) : 0
    const efficiencyScore = totalEnergyKWh > 0 ? round2(totalCompleted / totalEnergyKWh) : 0

    const carbonFootprint = round2(totalEnergyKWh * CO2_PER_KWH)

    const currentHour = new Date().getHours()
    const peakUsageHour = currentHour > 2 ? currentHour - Math.floor(randomBetween(1, 3)) : currentHour

    const trend: number[] = []
    for (let i = 0; i < 12; i++) {
      const baseEnergy = totalEnergyKWh / 12
      trend.push(round2(baseEnergy * randomBetween(0.6, 1.4)))
    }

    perRobot.sort((a, b) => b.energyKWh - a.energyKWh)

    return {
      totalEnergyKWh,
      energyPerTask,
      efficiencyScore,
      perRobot,
      carbonFootprint,
      chargingEnergy: totalChargingEnergy,
      peakUsageHour,
      trend,
    }
  }

  // =================================================================
  //  GEOFENCING / RESTRICTED ZONES
  // =================================================================

  private initRestrictedZones(): void {
    this.restrictedZones = [
      {
        id: generateId('zone'),
        name: 'Operating Room Sterile Zone',
        floor: 1,
        x: 35,
        y: 5,
        radius: 3,
        reason: 'Sterile environment - no robot access during procedures',
        enabled: true,
      },
      {
        id: generateId('zone'),
        name: 'Surgery Suite Active',
        floor: 2,
        x: 10,
        y: 25,
        radius: 3,
        reason: 'Active surgery area - restricted access',
        enabled: true,
      },
      {
        id: generateId('zone'),
        name: 'Admin Restricted',
        floor: 3,
        x: 10,
        y: 25,
        radius: 2,
        reason: 'Administrative area - authorized personnel only',
        enabled: true,
      },
    ]
  }

  getRestrictedZones(): typeof this.restrictedZones {
    return [...this.restrictedZones]
  }

  getGeofenceViolations(): typeof this.geofenceViolations {
    return [...this.geofenceViolations]
  }

  addRestrictedZone(zone: {
    name: string
    floor: number
    x: number
    y: number
    radius: number
    reason: string
    activeHours?: string
  }): typeof this.restrictedZones[number] {
    const newZone = {
      id: generateId('zone'),
      name: zone.name,
      floor: zone.floor,
      x: zone.x,
      y: zone.y,
      radius: zone.radius,
      reason: zone.reason,
      activeHours: zone.activeHours,
      enabled: true,
    }
    this.restrictedZones.push(newZone)
    logger.info(`Restricted zone added: ${newZone.name}`)
    return newZone
  }

  removeRestrictedZone(id: string): boolean {
    const idx = this.restrictedZones.findIndex((z) => z.id === id)
    if (idx === -1) return false
    this.restrictedZones.splice(idx, 1)
    logger.info(`Restricted zone removed: ${id}`)
    return true
  }

  toggleRestrictedZone(id: string): typeof this.restrictedZones[number] | null {
    const zone = this.restrictedZones.find((z) => z.id === id)
    if (!zone) return null
    zone.enabled = !zone.enabled
    logger.info(`Restricted zone ${zone.name} ${zone.enabled ? 'enabled' : 'disabled'}`)
    return zone
  }

  private checkGeofenceViolations(): void {
    for (const robot of this.robots.values()) {
      if (robot.status !== 'active') continue
      const robotFloor = this.robotFloors.get(robot.id) || 1

      for (const zone of this.restrictedZones) {
        if (!zone.enabled) continue
        if (zone.floor !== robotFloor) continue

        const dx = robot.position.x - zone.x
        const dy = robot.position.y - zone.y
        const dist = Math.sqrt(dx * dx + dy * dy)

        if (dist <= zone.radius) {
          // Check if we already reported this violation recently (within last 10 entries)
          const recent = this.geofenceViolations.slice(0, 10).some(
            (v) => v.robotId === robot.id && v.zoneId === zone.id
              && (Date.now() - new Date(v.timestamp).getTime()) < 30000
          )
          if (recent) continue

          const violation = {
            robotId: robot.id,
            robotName: robot.name,
            zoneId: zone.id,
            zoneName: zone.name,
            timestamp: isoNow(),
          }

          this.geofenceViolations.unshift(violation)
          if (this.geofenceViolations.length > 30) {
            this.geofenceViolations = this.geofenceViolations.slice(0, 30)
          }

          this.createAlert(
            'warning',
            `Geofence violation: ${robot.name} entered restricted zone "${zone.name}"`,
            robot.id,
            robot.name,
            'geofence-monitor',
            null,
            `${robot.name} detected inside "${zone.name}" (floor ${zone.floor}) at position (${robot.position.x.toFixed(1)}, ${robot.position.y.toFixed(1)}). Zone reason: ${zone.reason}`
          )

          this.emit(WS_EVENTS.GEOFENCE_VIOLATION, violation)

          // Auto-generate incident report for geofence violation
          this.generateIncidentReport('geofence_violation', robot.id)

          logger.warn(`Geofence violation: ${robot.name} in zone ${zone.name}`)
        }
      }
    }
  }

  // =================================================================
  //  SPEED LIMIT ZONES
  // =================================================================

  private initSpeedZones(): void {
    this.speedZones = [
      {
        id: generateId('szone'),
        name: 'Patient Rooms Corridor',
        floor: 1,
        x: 20,
        y: 22,
        radius: 5,
        maxSpeed: 0.3,
        reason: 'Near patient rooms',
      },
      {
        id: generateId('szone'),
        name: 'ICU Quiet Zone',
        floor: 2,
        x: 40,
        y: 25,
        radius: 4,
        maxSpeed: 0.2,
        reason: 'ICU quiet zone',
      },
      {
        id: generateId('szone'),
        name: 'Recovery Ward',
        floor: 2,
        x: 25,
        y: 15,
        radius: 3,
        maxSpeed: 0.25,
        reason: 'Recovery area',
      },
    ]
  }

  getSpeedZones(): typeof this.speedZones {
    return [...this.speedZones]
  }

  addSpeedZone(zone: {
    name: string
    floor: number
    x: number
    y: number
    radius: number
    maxSpeed: number
    reason: string
  }): typeof this.speedZones[number] {
    const newZone = {
      id: generateId('szone'),
      name: zone.name,
      floor: zone.floor,
      x: zone.x,
      y: zone.y,
      radius: zone.radius,
      maxSpeed: zone.maxSpeed,
      reason: zone.reason,
    }
    this.speedZones.push(newZone)
    logger.info(`Speed zone added: ${newZone.name}`)
    return newZone
  }

  removeSpeedZone(id: string): boolean {
    const idx = this.speedZones.findIndex((z) => z.id === id)
    if (idx === -1) return false
    this.speedZones.splice(idx, 1)
    logger.info(`Speed zone removed: ${id}`)
    return true
  }

  // =================================================================
  //  INCIDENT REPORT GENERATOR
  // =================================================================

  generateIncidentReport(
    type: 'collision' | 'task_failure' | 'sla_breach' | 'geofence_violation' | 'robot_error' | 'battery_critical',
    triggerId: string
  ): typeof this.incidentReports[number] {
    const now = isoNow()
    const robot = this.robots.get(triggerId)
    const robotName = robot ? robot.name : triggerId

    // Gather recent alerts for context
    const recentAlerts = this.alerts.slice(0, 15)

    // Build timeline from recent alerts/logs
    const timeline: Array<{ time: string; event: string }> = []
    const relevantAlerts = recentAlerts.filter(
      (a) => a.robotId === triggerId || type === 'collision'
    ).slice(0, 5)

    for (const alert of relevantAlerts) {
      timeline.push({ time: alert.timestamp, event: alert.message })
    }
    timeline.push({ time: now, event: `Incident report generated for ${type.replace(/_/g, ' ')}` })

    // Type-specific report data
    const severityMap: Record<typeof type, 'low' | 'medium' | 'high' | 'critical'> = {
      collision: 'high',
      task_failure: 'medium',
      sla_breach: 'medium',
      geofence_violation: 'high',
      robot_error: 'critical',
      battery_critical: 'medium',
    }

    const titleMap: Record<typeof type, string> = {
      collision: `Collision Warning Involving ${robotName}`,
      task_failure: `Task Failure Report - ${robotName}`,
      sla_breach: `SLA Breach Incident - ${robotName}`,
      geofence_violation: `Geofence Violation by ${robotName}`,
      robot_error: `Robot Error State - ${robotName}`,
      battery_critical: `Critical Battery Event - ${robotName}`,
    }

    const rootCauseMap: Record<typeof type, string> = {
      collision: `Two robots entered proximity threshold (<2m). Path planning overlap detected in shared corridor area.`,
      task_failure: `Task execution failed due to operational error. Robot ${robotName} was unable to complete the assigned delivery.`,
      sla_breach: `Service level agreement time threshold exceeded. Task took longer than the allowed window for its priority level.`,
      geofence_violation: `Robot ${robotName} entered a restricted zone. Navigation system did not properly enforce geofence boundaries.`,
      robot_error: `Robot ${robotName} entered error state. Hardware or software malfunction detected requiring intervention.`,
      battery_critical: `Robot ${robotName} battery dropped below critical threshold during active operation.`,
    }

    const correctiveActionsMap: Record<typeof type, string[]> = {
      collision: [
        'Recalibrate path planning to avoid corridor overlaps',
        'Increase minimum distance threshold for collision avoidance',
        'Review traffic patterns in affected area',
      ],
      task_failure: [
        'Reassign failed task to another available robot',
        'Inspect robot for hardware issues',
        'Review task parameters for feasibility',
      ],
      sla_breach: [
        'Adjust task priority and routing for faster delivery',
        'Consider adding more robots during peak hours',
        'Review SLA thresholds for feasibility',
      ],
      geofence_violation: [
        'Update navigation maps with correct restricted zone boundaries',
        'Recalibrate robot positioning system',
        'Add physical barriers if violations persist',
      ],
      robot_error: [
        'Run full diagnostics on affected robot',
        'Schedule preventive maintenance',
        'Review error logs for root cause analysis',
        'Ensure backup robot is available',
      ],
      battery_critical: [
        'Adjust charging schedule to prevent low battery during operations',
        'Review battery health and consider replacement if degraded',
        'Optimize task routing to include charging checkpoints',
      ],
    }

    // Gather affected tasks
    const affectedTasks: string[] = []
    if (robot?.currentTask) {
      affectedTasks.push(robot.currentTask)
    }

    const summary = `${titleMap[type]}: At ${new Date(now).toLocaleTimeString()}, ${rootCauseMap[type]} ${relevantAlerts.length} related alert(s) were recorded in the preceding period.`

    const report = {
      id: generateId('incident'),
      type,
      severity: severityMap[type],
      title: titleMap[type],
      summary,
      timeline,
      rootCause: rootCauseMap[type],
      affectedRobots: robot ? [robot.name] : [triggerId],
      affectedTasks,
      correctiveActions: correctiveActionsMap[type],
      generatedAt: now,
      status: 'open' as const,
    }

    this.incidentReports.unshift(report)
    if (this.incidentReports.length > 50) {
      this.incidentReports = this.incidentReports.slice(0, 50)
    }

    logger.info(`Incident report generated: ${report.title} (${report.id})`)
    return report
  }

  getIncidentReports(): typeof this.incidentReports {
    return [...this.incidentReports]
  }
}

// ---------------------------------------------------------------------------
// Export singleton (named `simulation` for backward compat with controllers)
// ---------------------------------------------------------------------------

export const simulation = SimulationService.getInstance()
export const simulationService = simulation
export default simulation
