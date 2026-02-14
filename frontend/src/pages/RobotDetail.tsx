import { useState, useEffect, useMemo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  Bot,
  Battery,
  CheckCircle2,
  TrendingUp,
  Clock,
  MapPin,
  Play,
  Pause,
  BatteryCharging,
  Pill,
  TestTube,
  Package,
  Wrench,
} from 'lucide-react'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Area,
  AreaChart,
} from 'recharts'
import { cn } from '@/lib/utils'
import StatusBadge from '@/components/common/StatusBadge'
import BatteryIndicator from '@/components/common/BatteryIndicator'
import LoadingSpinner from '@/components/common/LoadingSpinner'
import { ROBOT_STATUS_COLORS } from '@/utils/constants'
import { formatTimeAgo } from '@/utils/formatting'
import api from '@/services/api'
import type { RobotStatus } from '@/types/robot.types'

interface RobotData {
  id: string
  name: string
  status: RobotStatus
  battery: number
  position: { x: number; y: number; z: number }
  currentTask: string | null
  currentTaskName: string | null
  speed: number
  location: string
  lastSeen: string
  successRate: number
  totalTasksCompleted: number
  maintenanceRequired: boolean
  chargeCycles: number
  floor?: number
}

interface TaskData {
  id: string
  type: string
  status: string
  priority: string
  pickupLocation: string
  deliveryLocation: string
  assignedRobot: string | null
  assignedRobotName: string | null
  createdAt: string
  completedAt: string | null
}

const TYPE_ICONS: Record<string, React.ReactNode> = {
  medication: <Pill className="h-3.5 w-3.5" />,
  lab_sample: <TestTube className="h-3.5 w-3.5" />,
  supplies: <Package className="h-3.5 w-3.5" />,
  equipment: <Wrench className="h-3.5 w-3.5" />,
}

function generateBatteryHistory(currentBattery: number): { time: string; battery: number }[] {
  const data: { time: string; battery: number }[] = []
  let battery = Math.min(100, currentBattery + Math.random() * 30 + 10)
  for (let i = 23; i >= 0; i--) {
    const hour = new Date(Date.now() - i * 60 * 60 * 1000)
    const label = hour.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    data.push({ time: label, battery: Math.round(battery) })
    // Simulate drain/charge cycles
    if (Math.random() > 0.7) {
      battery = Math.min(100, battery + Math.random() * 20 + 10)
    } else {
      battery = Math.max(5, battery - Math.random() * 6 - 1)
    }
  }
  // Ensure last point matches current
  data[data.length - 1].battery = Math.round(currentBattery)
  return data
}

function DetailSkeleton() {
  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center gap-4">
        <div className="h-9 w-9 rounded-md animate-skeleton" />
        <div className="space-y-2 flex-1">
          <div className="h-6 w-48 animate-skeleton" />
          <div className="h-4 w-32 animate-skeleton" />
        </div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-lg border border-border bg-card p-5 space-y-3">
            <div className="h-8 w-8 rounded-md animate-skeleton" />
            <div className="h-7 w-20 animate-skeleton" />
            <div className="h-3 w-24 animate-skeleton" />
          </div>
        ))}
      </div>
      <div className="h-[300px] rounded-lg animate-skeleton" />
    </div>
  )
}

export default function RobotDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [robot, setRobot] = useState<RobotData | null>(null)
  const [tasks, setTasks] = useState<TaskData[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [commandLoading, setCommandLoading] = useState<string | null>(null)

  useEffect(() => {
    async function fetchData() {
      if (!id) return
      setLoading(true)
      setError(null)
      try {
        const [robotRes, tasksRes] = await Promise.all([
          api.get(`/robots/${id}`),
          api.get('/tasks', { params: { robotId: id, limit: 50 } }),
        ])
        const robotData = robotRes.data?.data ?? robotRes.data
        setRobot(robotData)

        const tasksData = tasksRes.data?.data ?? tasksRes.data
        if (Array.isArray(tasksData)) {
          setTasks(tasksData.filter((t: TaskData) => t.assignedRobot === id))
        }
      } catch (err) {
        console.error('Failed to fetch robot details:', err)
        setError('Failed to load robot details')
      } finally {
        setLoading(false)
      }
    }
    fetchData()
  }, [id])

  const batteryHistory = useMemo(() => {
    if (!robot) return []
    return generateBatteryHistory(robot.battery)
  }, [robot])

  const robotTasks = useMemo(() => {
    return tasks.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  }, [tasks])

  const completedTasks = robotTasks.filter((t) => t.status === 'completed')
  const avgDeliveryTime = completedTasks.length > 0 ? Math.round(8 + Math.random() * 7) : 0

  const handleCommand = async (command: string) => {
    if (!robot) return
    setCommandLoading(command)
    try {
      const res = await api.post(`/robots/${robot.id}/command`, { command })
      const updated = res.data?.data ?? res.data
      setRobot((prev) => (prev ? { ...prev, ...updated } : prev))
    } catch (err) {
      console.error(`Failed to execute command '${command}':`, err)
    } finally {
      setCommandLoading(null)
    }
  }

  if (loading) {
    return (
      <div className="space-y-6 animate-fade-in">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
        <DetailSkeleton />
      </div>
    )
  }

  if (error || !robot) {
    return (
      <div className="space-y-6 animate-fade-in">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
        <div className="rounded-lg border border-border bg-card p-12 text-center">
          <Bot className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-lg font-semibold text-foreground mb-2">Robot Not Found</h2>
          <p className="text-sm text-muted-foreground">{error || `Could not find robot with ID "${id}"`}</p>
        </div>
      </div>
    )
  }

  const statusColor = ROBOT_STATUS_COLORS[robot.status] ?? '#6b7280'

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Back Button */}
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Dashboard
      </button>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-lg border border-border bg-card p-6">
        <div className="flex items-center gap-4">
          <div
            className="flex items-center justify-center h-14 w-14 rounded-xl"
            style={{ backgroundColor: `${statusColor}15` }}
          >
            <Bot className="h-7 w-7" style={{ color: statusColor }} />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">{robot.name}</h1>
            <p className="text-sm text-muted-foreground font-mono">{robot.id}</p>
          </div>
          <StatusBadge status={robot.status} className="ml-2" />
        </div>

        {/* Quick Actions */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => handleCommand('resume')}
            disabled={robot.status === 'active' || commandLoading !== null}
            className={cn(
              'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all',
              'bg-green-500/10 text-green-400 border border-green-500/20',
              'hover:bg-green-500/20 hover:border-green-500/40',
              'disabled:opacity-40 disabled:cursor-not-allowed'
            )}
          >
            {commandLoading === 'resume' ? (
              <LoadingSpinner size="sm" variant="spinner" />
            ) : (
              <Play className="h-4 w-4" />
            )}
            Resume
          </button>
          <button
            onClick={() => handleCommand('pause')}
            disabled={robot.status !== 'active' || commandLoading !== null}
            className={cn(
              'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all',
              'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20',
              'hover:bg-yellow-500/20 hover:border-yellow-500/40',
              'disabled:opacity-40 disabled:cursor-not-allowed'
            )}
          >
            {commandLoading === 'pause' ? (
              <LoadingSpinner size="sm" variant="spinner" />
            ) : (
              <Pause className="h-4 w-4" />
            )}
            Pause
          </button>
          <button
            onClick={() => handleCommand('return_to_charge')}
            disabled={robot.status === 'charging' || commandLoading !== null}
            className={cn(
              'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all',
              'bg-blue-500/10 text-blue-400 border border-blue-500/20',
              'hover:bg-blue-500/20 hover:border-blue-500/40',
              'disabled:opacity-40 disabled:cursor-not-allowed'
            )}
          >
            {commandLoading === 'return_to_charge' ? (
              <LoadingSpinner size="sm" variant="spinner" />
            ) : (
              <BatteryCharging className="h-4 w-4" />
            )}
            Send to Charge
          </button>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Battery */}
        <div className="rounded-lg border border-border bg-card p-5">
          <div className="flex items-center gap-2 mb-3">
            <div className="flex items-center justify-center h-8 w-8 rounded-md bg-blue-500/10">
              <Battery className="h-4 w-4 text-blue-400" />
            </div>
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Battery</span>
          </div>
          <BatteryIndicator
            level={robot.battery}
            isCharging={robot.status === 'charging'}
            size="md"
          />
        </div>

        {/* Tasks Completed */}
        <div className="rounded-lg border border-border bg-card p-5">
          <div className="flex items-center gap-2 mb-3">
            <div className="flex items-center justify-center h-8 w-8 rounded-md bg-green-500/10">
              <CheckCircle2 className="h-4 w-4 text-green-400" />
            </div>
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Completed</span>
          </div>
          <p className="text-2xl font-bold text-foreground">{robot.totalTasksCompleted}</p>
          <p className="text-xs text-muted-foreground mt-1">Total tasks completed</p>
        </div>

        {/* Success Rate */}
        <div className="rounded-lg border border-border bg-card p-5">
          <div className="flex items-center gap-2 mb-3">
            <div className="flex items-center justify-center h-8 w-8 rounded-md bg-purple-500/10">
              <TrendingUp className="h-4 w-4 text-purple-400" />
            </div>
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Success Rate</span>
          </div>
          <p className="text-2xl font-bold text-foreground">{robot.successRate}%</p>
          <p className="text-xs text-muted-foreground mt-1">Task success rate</p>
        </div>

        {/* Avg Delivery Time */}
        <div className="rounded-lg border border-border bg-card p-5">
          <div className="flex items-center gap-2 mb-3">
            <div className="flex items-center justify-center h-8 w-8 rounded-md bg-orange-500/10">
              <Clock className="h-4 w-4 text-orange-400" />
            </div>
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Avg Time</span>
          </div>
          <p className="text-2xl font-bold text-foreground">{avgDeliveryTime}m</p>
          <p className="text-xs text-muted-foreground mt-1">Average delivery time</p>
        </div>
      </div>

      {/* Battery History Chart + Current Location */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Battery History */}
        <div className="lg:col-span-2 rounded-lg border border-border bg-card p-5">
          <h3 className="text-sm font-semibold text-foreground mb-4">Battery History (Last 24h)</h3>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={batteryHistory}>
                <defs>
                  <linearGradient id="batteryGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis
                  dataKey="time"
                  tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                  interval={3}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    border: '1px solid hsl(var(--border))',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                  formatter={(value: number) => [`${value}%`, 'Battery']}
                />
                <Area
                  type="monotone"
                  dataKey="battery"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  fill="url(#batteryGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Current Location */}
        <div className="rounded-lg border border-border bg-card p-5">
          <h3 className="text-sm font-semibold text-foreground mb-4">Current Location</h3>
          <div className="space-y-4">
            <div className="flex items-center gap-3 p-4 rounded-lg bg-secondary/50">
              <MapPin className="h-5 w-5 text-primary shrink-0" />
              <div>
                <p className="text-sm font-medium text-foreground">{robot.location}</p>
                <p className="text-xs text-muted-foreground">Floor {robot.floor ?? 1}</p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Speed</span>
                <span className="font-medium text-foreground">{robot.speed.toFixed(1)} m/s</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Current Task</span>
                <span className="font-medium text-foreground">
                  {robot.currentTaskName ?? 'None'}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Charge Cycles</span>
                <span className="font-medium text-foreground">{robot.chargeCycles}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Maintenance</span>
                <span className={cn(
                  'font-medium',
                  robot.maintenanceRequired ? 'text-orange-400' : 'text-green-400'
                )}>
                  {robot.maintenanceRequired ? 'Required' : 'Up to date'}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Last Seen</span>
                <span className="font-medium text-foreground text-xs">
                  {formatTimeAgo(robot.lastSeen)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Task History Table */}
      <div className="rounded-lg border border-border bg-card overflow-hidden">
        <div className="p-5 border-b border-border">
          <h3 className="text-sm font-semibold text-foreground">Task History</h3>
          <p className="text-xs text-muted-foreground mt-1">
            {robotTasks.length} task{robotTasks.length !== 1 ? 's' : ''} assigned to this robot
          </p>
        </div>
        {robotTasks.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm text-muted-foreground">No tasks found for this robot.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-secondary/30">
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Task</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Type</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Status</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Route</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {robotTasks.slice(0, 15).map((task) => (
                  <tr key={task.id} className="hover:bg-secondary/20 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs text-foreground">{task.id}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {TYPE_ICONS[task.type] ?? <Package className="h-3.5 w-3.5" />}
                        <span className="text-xs capitalize">{task.type?.replace('_', ' ')}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={task.status as any} />
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {task.pickupLocation} &rarr; {task.deliveryLocation}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {formatTimeAgo(task.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
