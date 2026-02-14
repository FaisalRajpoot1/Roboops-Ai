import { useState, useEffect, useCallback } from 'react'
import { cn } from '@/lib/utils'
import Modal from '@/components/common/Modal'
import StatusBadge from '@/components/common/StatusBadge'
import BatteryIndicator from '@/components/common/BatteryIndicator'
import RobotControls from '@/components/robots/RobotControls'
import RobotCameraFeed from '@/components/vision/RobotCameraFeed'
import { formatTimeAgo, formatSpeed, formatPercentage } from '@/utils/formatting'
import { ROBOT_STATUS_COLORS } from '@/utils/constants'
import api from '@/services/api'
import type { Robot as SliceRobot } from '@/store/slices/robotsSlice'
import type { Robot as FullRobot, SensorData } from '@/types/robot.types'
import {
  Bot,
  MapPin,
  Gauge,
  Target,
  CheckCircle2,
  Zap,
  ClipboardList,
  Activity,
  Camera,
  Radar,
  Navigation,
  Clock,
  TrendingUp,
  ArrowRight,
} from 'lucide-react'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts'

interface RobotDetailModalProps {
  robot: SliceRobot
  isOpen: boolean
  onClose: () => void
}

interface RobotDetail extends FullRobot {
  recentActivity?: ActivityEntry[]
  performanceHistory?: PerformancePoint[]
  currentTaskDetail?: TaskDetail | null
}

interface ActivityEntry {
  id: string
  action: string
  timestamp: string
  details?: string
}

interface TaskDetail {
  id: string
  type: string
  pickupLocation: string
  deliveryLocation: string
  progress: number
  status: string
}

interface PerformancePoint {
  date: string
  completionRate: number
}

/** Generate mock performance history when backend doesn't provide it */
function generateMockPerformance(successRate: number): PerformancePoint[] {
  const points: PerformancePoint[] = []
  const now = new Date()
  for (let i = 6; i >= 0; i--) {
    const date = new Date(now)
    date.setDate(date.getDate() - i)
    const variance = (Math.random() - 0.5) * 15
    const rate = Math.min(100, Math.max(40, successRate + variance))
    points.push({
      date: date.toLocaleDateString('en-US', { weekday: 'short' }),
      completionRate: Math.round(rate * 10) / 10,
    })
  }
  return points
}

/** Generate mock recent activity when backend doesn't provide it */
function generateMockActivity(robot: SliceRobot): ActivityEntry[] {
  const activities: ActivityEntry[] = []
  const actions = [
    { action: 'Status changed', details: `Status updated to ${robot.status}` },
    { action: 'Battery update', details: `Battery at ${Math.round(robot.battery)}%` },
    { action: 'Position updated', details: `Moved to (${robot.position.x.toFixed(1)}, ${robot.position.y.toFixed(1)})` },
    { action: 'Task completed', details: 'Delivery task finished successfully' },
    { action: 'System check', details: 'All sensors operational' },
  ]

  const now = Date.now()
  for (let i = 0; i < 5; i++) {
    const entry = actions[i % actions.length]
    activities.push({
      id: `activity-${i}`,
      action: entry.action,
      details: entry.details,
      timestamp: new Date(now - i * 300000).toISOString(),
    })
  }
  return activities
}

export default function RobotDetailModal({ robot, isOpen, onClose }: RobotDetailModalProps) {
  const [detail, setDetail] = useState<RobotDetail | null>(null)
  const [loading, setLoading] = useState(false)

  const statusColor = ROBOT_STATUS_COLORS[robot.status] ?? '#6b7280'

  const fetchDetail = useCallback(async () => {
    setLoading(true)
    try {
      const response = await api.get(`/robots/${robot.id}`)
      const data = response.data?.data ?? response.data
      setDetail(data)
    } catch {
      // If fetch fails, build detail from the redux robot data
      setDetail(null)
    } finally {
      setLoading(false)
    }
  }, [robot.id])

  useEffect(() => {
    if (isOpen) {
      fetchDetail()
    }
  }, [isOpen, fetchDetail])

  // Merge redux data with fetched detail
  const sensorData: SensorData | null = detail?.sensorData ?? null
  const successRate = detail?.successRate ?? robot.successRate ?? 92
  const totalTasks = detail?.totalTasksCompleted ?? robot.totalTasksCompleted ?? 0
  const chargeCycles = detail?.chargeCycles ?? 0
  const location = detail?.location ?? (robot as any).location ?? 'Unknown Location'
  const performanceHistory = detail?.performanceHistory ?? generateMockPerformance(successRate)
  const recentActivity = detail?.recentActivity ?? generateMockActivity(robot)
  const currentTaskDetail = detail?.currentTaskDetail ?? null

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="xl">
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <div className="flex flex-col items-center gap-3">
            <div className="h-8 w-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-muted-foreground">Loading robot details...</p>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* ─── Header ─── */}
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-4">
              <div
                className="flex items-center justify-center h-14 w-14 rounded-xl"
                style={{
                  backgroundColor: `${statusColor}15`,
                  boxShadow: robot.status === 'active' ? `0 0 20px ${statusColor}25` : 'none',
                }}
              >
                <Bot className="h-7 w-7" style={{ color: statusColor }} />
              </div>
              <div>
                <h2 className="text-xl font-bold text-foreground">{robot.name}</h2>
                <p className="text-sm text-muted-foreground font-mono">{robot.id}</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Last seen {formatTimeAgo(robot.lastSeen)}
                </p>
              </div>
            </div>
            <StatusBadge status={robot.status} />
          </div>

          {/* ─── Stats Grid ─── */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {/* Battery */}
            <div className="bg-secondary/50 rounded-lg p-4 border border-border">
              <div className="flex items-center gap-2 mb-2">
                <Zap className="h-4 w-4 text-muted-foreground" />
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Battery</span>
              </div>
              <BatteryIndicator
                level={robot.battery}
                isCharging={robot.status === 'charging'}
                size="md"
              />
            </div>

            {/* Speed */}
            <div className="bg-secondary/50 rounded-lg p-4 border border-border">
              <div className="flex items-center gap-2 mb-2">
                <Gauge className="h-4 w-4 text-muted-foreground" />
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Speed</span>
              </div>
              <p className="text-xl font-bold text-foreground tabular-nums">{formatSpeed(robot.speed)}</p>
            </div>

            {/* Location */}
            <div className="bg-secondary/50 rounded-lg p-4 border border-border">
              <div className="flex items-center gap-2 mb-2">
                <MapPin className="h-4 w-4 text-muted-foreground" />
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Location</span>
              </div>
              <p className="text-sm font-medium text-foreground truncate">{location}</p>
            </div>

            {/* Success Rate */}
            <div className="bg-secondary/50 rounded-lg p-4 border border-border">
              <div className="flex items-center gap-2 mb-2">
                <Target className="h-4 w-4 text-muted-foreground" />
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Success Rate</span>
              </div>
              <p className="text-xl font-bold text-foreground tabular-nums">
                {formatPercentage(successRate, 0)}
              </p>
              <div className="mt-1.5 w-full h-1.5 rounded-full bg-secondary overflow-hidden">
                <div
                  className={cn(
                    'h-full rounded-full transition-all duration-700',
                    successRate >= 80 ? 'bg-green-500' : successRate >= 60 ? 'bg-yellow-500' : 'bg-red-500'
                  )}
                  style={{ width: `${successRate}%` }}
                />
              </div>
            </div>

            {/* Total Tasks */}
            <div className="bg-secondary/50 rounded-lg p-4 border border-border">
              <div className="flex items-center gap-2 mb-2">
                <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Tasks Done</span>
              </div>
              <p className="text-xl font-bold text-foreground tabular-nums">{totalTasks}</p>
            </div>

            {/* Charge Cycles */}
            <div className="bg-secondary/50 rounded-lg p-4 border border-border">
              <div className="flex items-center gap-2 mb-2">
                <Zap className="h-4 w-4 text-muted-foreground" />
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Charge Cycles</span>
              </div>
              <p className="text-xl font-bold text-foreground tabular-nums">{chargeCycles}</p>
            </div>
          </div>

          {/* ─── Current Task ─── */}
          {(robot.currentTask || currentTaskDetail) && (
            <div className="bg-secondary/50 rounded-lg p-4 border border-border">
              <div className="flex items-center gap-2 mb-3">
                <ClipboardList className="h-4 w-4 text-primary" />
                <span className="text-sm font-semibold text-foreground">Current Task</span>
              </div>
              {currentTaskDetail ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-sm">
                    <span className="text-muted-foreground">Type:</span>
                    <span className="text-foreground font-medium capitalize">{currentTaskDetail.type.replace(/_/g, ' ')}</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <span className="text-muted-foreground">{currentTaskDetail.pickupLocation}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-primary" />
                    <span className="text-foreground">{currentTaskDetail.deliveryLocation}</span>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs text-muted-foreground">Progress</span>
                      <span className="text-xs font-medium text-foreground tabular-nums">
                        {currentTaskDetail.progress}%
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-secondary overflow-hidden">
                      <div
                        className="h-full rounded-full bg-primary transition-all duration-700 progress-bar-shimmer"
                        style={{ width: `${currentTaskDetail.progress}%` }}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-foreground">
                  {(robot as any).currentTaskName ?? robot.currentTask}
                </p>
              )}
            </div>
          )}

          {/* ─── Performance History Chart ─── */}
          <div className="bg-secondary/50 rounded-lg p-4 border border-border">
            <div className="flex items-center gap-2 mb-3">
              <TrendingUp className="h-4 w-4 text-primary" />
              <span className="text-sm font-semibold text-foreground">Performance History</span>
              <span className="text-xs text-muted-foreground ml-auto">Last 7 days</span>
            </div>
            <div className="h-[180px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={performanceHistory}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis
                    dataKey="date"
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    axisLine={{ stroke: '#1e293b' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    axisLine={{ stroke: '#1e293b' }}
                    tickLine={false}
                    width={35}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111827',
                      border: '1px solid #1e293b',
                      borderRadius: '8px',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                    formatter={(value: number | undefined) => [`${value ?? 0}%`, 'Completion Rate']}
                  />
                  <Line
                    type="monotone"
                    dataKey="completionRate"
                    stroke="#3b82f6"
                    strokeWidth={2}
                    dot={{ fill: '#3b82f6', r: 3 }}
                    activeDot={{ fill: '#3b82f6', r: 5, stroke: '#111827', strokeWidth: 2 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* ─── Sensor Data ─── */}
          {sensorData && (
            <div className="bg-secondary/50 rounded-lg p-4 border border-border">
              <div className="flex items-center gap-2 mb-3">
                <Radar className="h-4 w-4 text-primary" />
                <span className="text-sm font-semibold text-foreground">Sensor Data</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Lidar */}
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <Radar className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="text-xs font-medium text-muted-foreground uppercase">Lidar</span>
                  </div>
                  {sensorData.lidar ? (
                    <div className="text-sm text-foreground">
                      <p>Ranges: {sensorData.lidar.ranges.length} points</p>
                      <p className="text-xs text-muted-foreground">
                        Min: {Math.min(...sensorData.lidar.ranges).toFixed(2)}m |
                        Max: {Math.max(...sensorData.lidar.ranges).toFixed(2)}m
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Angle: {sensorData.lidar.angleMin.toFixed(1)} to {sensorData.lidar.angleMax.toFixed(1)} rad
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground italic">No data</p>
                  )}
                </div>

                {/* Odometry */}
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <Navigation className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="text-xs font-medium text-muted-foreground uppercase">Odometry</span>
                  </div>
                  {sensorData.odometry ? (
                    <div className="text-sm text-foreground">
                      <p className="text-xs text-muted-foreground">
                        Pos: ({sensorData.odometry.position.x.toFixed(2)}, {sensorData.odometry.position.y.toFixed(2)})
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Linear: {sensorData.odometry.linearVelocity.toFixed(2)} m/s
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Angular: {sensorData.odometry.angularVelocity.toFixed(2)} rad/s
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground italic">No data</p>
                  )}
                </div>

                {/* Camera */}
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <Camera className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="text-xs font-medium text-muted-foreground uppercase">Camera</span>
                  </div>
                  {sensorData.camera ? (
                    <div className="text-sm">
                      <p className={cn(
                        'text-xs font-medium',
                        sensorData.camera.imageUrl ? 'text-green-400' : 'text-yellow-400'
                      )}>
                        {sensorData.camera.imageUrl ? 'Active' : 'Standby'}
                      </p>
                      {sensorData.camera.lastCapture && (
                        <p className="text-xs text-muted-foreground">
                          Last: {formatTimeAgo(sensorData.camera.lastCapture)}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground italic">No data</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ─── Camera Feed ─── */}
          <div className="bg-secondary/50 rounded-lg p-4 border border-border">
            <RobotCameraFeed robotId={robot.id} robotName={robot.name} />
          </div>

          {/* ─── Action Buttons ─── */}
          <div className="bg-secondary/50 rounded-lg p-4 border border-border">
            <div className="flex items-center gap-2 mb-3">
              <Activity className="h-4 w-4 text-primary" />
              <span className="text-sm font-semibold text-foreground">Robot Controls</span>
            </div>
            <RobotControls robot={robot} onCommandSuccess={fetchDetail} />
          </div>

          {/* ─── Recent Activity Log ─── */}
          <div className="bg-secondary/50 rounded-lg p-4 border border-border">
            <div className="flex items-center gap-2 mb-3">
              <Clock className="h-4 w-4 text-primary" />
              <span className="text-sm font-semibold text-foreground">Recent Activity</span>
            </div>
            <div className="space-y-0">
              {recentActivity.slice(0, 5).map((entry, index) => (
                <div
                  key={entry.id}
                  className={cn(
                    'flex items-start gap-3 py-2.5',
                    index < recentActivity.length - 1 && 'border-b border-border/50'
                  )}
                >
                  <div className="mt-1.5 h-1.5 w-1.5 rounded-full bg-primary shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground">{entry.action}</p>
                    {entry.details && (
                      <p className="text-xs text-muted-foreground mt-0.5 truncate">{entry.details}</p>
                    )}
                  </div>
                  <span className="text-[10px] text-muted-foreground shrink-0 tabular-nums">
                    {formatTimeAgo(entry.timestamp)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </Modal>
  )
}
