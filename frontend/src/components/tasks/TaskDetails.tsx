import {
  Pill,
  TestTube,
  Package,
  Wrench,
  MapPin,
  ArrowRight,
  Bot,
  Clock,
  AlertTriangle,
  RotateCcw,
  XCircle,
  CheckCircle,
  Circle,
  FileText,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import Modal from '@/components/common/Modal'
import StatusBadge from '@/components/common/StatusBadge'
import PriorityBadge from '@/components/common/PriorityBadge'
import { formatTimestamp, formatTimeAgo } from '@/utils/formatting'
import type { ExtendedTask, TaskEvent } from './mockTasks'
import type { TaskStatus, TaskPriority } from '@/types/task.types'

interface TaskDetailsProps {
  task: ExtendedTask
  isOpen: boolean
  onClose: () => void
}

const TYPE_ICONS: Record<string, React.ReactNode> = {
  medication: <Pill className="h-5 w-5" />,
  lab_sample: <TestTube className="h-5 w-5" />,
  supplies: <Package className="h-5 w-5" />,
  equipment: <Wrench className="h-5 w-5" />,
}

const TYPE_COLORS: Record<string, string> = {
  medication: 'text-emerald-400 bg-emerald-400/15',
  lab_sample: 'text-purple-400 bg-purple-400/15',
  supplies: 'text-blue-400 bg-blue-400/15',
  equipment: 'text-amber-400 bg-amber-400/15',
}

const TYPE_LABELS: Record<string, string> = {
  medication: 'Medication Delivery',
  lab_sample: 'Lab Sample Collection',
  supplies: 'Supplies Delivery',
  equipment: 'Equipment Transport',
}

function mapStatusForBadge(status: string): TaskStatus {
  if (status === 'active') return 'in_progress'
  return status as TaskStatus
}

function mapPriorityForBadge(priority: string): TaskPriority {
  if (priority === 'critical') return 'urgent'
  return priority as TaskPriority
}

function getEventIcon(type: TaskEvent['type']) {
  switch (type) {
    case 'success':
      return <CheckCircle className="h-3.5 w-3.5 text-success" />
    case 'warning':
      return <AlertTriangle className="h-3.5 w-3.5 text-warning" />
    case 'error':
      return <XCircle className="h-3.5 w-3.5 text-destructive" />
    default:
      return <Circle className="h-3.5 w-3.5 text-info" />
  }
}

interface TimelineStep {
  label: string
  timestamp: string | null
  isActive: boolean
  isCompleted: boolean
  isFailed: boolean
}

function getTimeline(task: ExtendedTask): TimelineStep[] {
  const isFailed = task.status === 'failed'

  const steps: TimelineStep[] = [
    {
      label: 'Created',
      timestamp: task.createdAt,
      isActive: false,
      isCompleted: true,
      isFailed: false,
    },
    {
      label: 'Assigned',
      timestamp: task.assignedAt,
      isActive: !task.assignedAt,
      isCompleted: !!task.assignedAt,
      isFailed: false,
    },
    {
      label: 'Started',
      timestamp: task.startedAt,
      isActive: !!task.assignedAt && !task.startedAt,
      isCompleted: !!task.startedAt,
      isFailed: false,
    },
  ]

  if (isFailed) {
    steps.push({
      label: 'Failed',
      timestamp: task.updatedAt ?? null,
      isActive: false,
      isCompleted: false,
      isFailed: true,
    })
  } else {
    steps.push({
      label: 'Completed',
      timestamp: task.completedAt,
      isActive: !!task.startedAt && !task.completedAt,
      isCompleted: !!task.completedAt,
      isFailed: false,
    })
  }

  return steps
}

export default function TaskDetails({ task, isOpen, onClose }: TaskDetailsProps) {
  const timeline = getTimeline(task)
  const progressColor =
    task.progress >= 80
      ? 'bg-success'
      : task.progress >= 50
        ? 'bg-primary'
        : task.progress >= 25
          ? 'bg-warning'
          : 'bg-muted-foreground'

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="lg">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div
            className={cn(
              'flex items-center justify-center h-10 w-10 rounded-lg',
              TYPE_COLORS[task.type]
            )}
          >
            {TYPE_ICONS[task.type]}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-semibold text-foreground">{task.id}</h3>
              <StatusBadge status={mapStatusForBadge(task.status)} />
              <PriorityBadge priority={mapPriorityForBadge(task.priority)} />
            </div>
            <p className="text-sm text-muted-foreground">{TYPE_LABELS[task.type]}</p>
          </div>
        </div>
      </div>

      {/* Timeline */}
      <div className="mb-6">
        <h4 className="text-sm font-medium text-foreground mb-3">Timeline</h4>
        <div className="flex items-start gap-0">
          {timeline.map((step, index) => (
            <div key={step.label} className="flex-1 relative">
              <div className="flex flex-col items-center">
                {/* Dot */}
                <div
                  className={cn(
                    'h-3.5 w-3.5 rounded-full border-2 z-10',
                    step.isCompleted && 'bg-success border-success',
                    step.isFailed && 'bg-destructive border-destructive',
                    step.isActive && 'bg-primary border-primary animate-pulse',
                    !step.isCompleted &&
                      !step.isFailed &&
                      !step.isActive &&
                      'bg-secondary border-border'
                  )}
                />
                {/* Line */}
                {index < timeline.length - 1 && (
                  <div
                    className={cn(
                      'absolute top-[7px] left-[calc(50%+7px)] right-[calc(-50%+7px)] h-0.5',
                      step.isCompleted ? 'bg-success' : 'bg-border'
                    )}
                  />
                )}
                {/* Label */}
                <span className="text-xs text-muted-foreground mt-2">{step.label}</span>
                {step.timestamp && (
                  <span className="text-[10px] text-muted-foreground/70">
                    {formatTimeAgo(step.timestamp)}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Route Info */}
      <div className="mb-6 rounded-lg border border-border bg-secondary/50 p-4">
        <h4 className="text-sm font-medium text-foreground mb-3">Route</h4>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 flex-1">
            <div className="flex items-center justify-center h-8 w-8 rounded-md bg-primary/15 text-primary">
              <MapPin className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Pickup</p>
              <p className="text-sm font-medium text-foreground">{task.pickupLocation}</p>
            </div>
          </div>
          <ArrowRight className="h-5 w-5 text-muted-foreground shrink-0" />
          <div className="flex items-center gap-2 flex-1">
            <div className="flex items-center justify-center h-8 w-8 rounded-md bg-success/15 text-success">
              <MapPin className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Delivery</p>
              <p className="text-sm font-medium text-foreground">{task.deliveryLocation}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Robot & Progress */}
      <div className="grid grid-cols-2 gap-4 mb-6">
        {/* Assigned Robot */}
        <div className="rounded-lg border border-border bg-secondary/50 p-4">
          <h4 className="text-sm font-medium text-foreground mb-2">Assigned Robot</h4>
          {task.assignedRobot ? (
            <div className="flex items-center gap-2">
              <div className="flex items-center justify-center h-8 w-8 rounded-md bg-info/15 text-info">
                <Bot className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-medium text-foreground">{task.assignedRobot}</p>
                <p className="text-xs text-muted-foreground">
                  {task.status === 'active' ? 'Currently executing' : 'Assigned'}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Not yet assigned</p>
          )}
        </div>

        {/* ETA / Timing */}
        <div className="rounded-lg border border-border bg-secondary/50 p-4">
          <h4 className="text-sm font-medium text-foreground mb-2">Timing</h4>
          <div className="flex items-center gap-2">
            <div className="flex items-center justify-center h-8 w-8 rounded-md bg-warning/15 text-warning">
              <Clock className="h-4 w-4" />
            </div>
            <div>
              {task.estimatedTime ? (
                <>
                  <p className="text-sm font-medium text-foreground">
                    ~{task.estimatedTime} min remaining
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {task.deadline ? `Deadline: ${formatTimestamp(task.deadline)}` : 'No deadline'}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm font-medium text-foreground">
                    {task.status === 'completed' ? 'Completed' : task.status === 'failed' ? 'Failed' : 'Estimating...'}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Created {formatTimeAgo(task.createdAt)}
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Progress Bar (large) */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-sm font-medium text-foreground">Progress</h4>
          <span className="text-sm font-semibold text-foreground">{task.progress}%</span>
        </div>
        <div className="h-3 w-full rounded-full bg-secondary overflow-hidden">
          <div
            className={cn('h-full rounded-full transition-all duration-500', progressColor)}
            style={{ width: `${task.progress}%` }}
          />
        </div>
      </div>

      {/* Failure Reason */}
      {task.failureReason && (
        <div className="mb-6 rounded-lg border border-destructive/40 bg-destructive/10 p-4">
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle className="h-4 w-4 text-destructive" />
            <h4 className="text-sm font-medium text-destructive">Failure Reason</h4>
          </div>
          <p className="text-sm text-destructive/90">{task.failureReason}</p>
        </div>
      )}

      {/* Special Instructions */}
      {task.specialInstructions && (
        <div className="mb-6 rounded-lg border border-border bg-secondary/50 p-4">
          <div className="flex items-center gap-2 mb-2">
            <FileText className="h-4 w-4 text-muted-foreground" />
            <h4 className="text-sm font-medium text-foreground">Special Instructions</h4>
          </div>
          <p className="text-sm text-muted-foreground">{task.specialInstructions}</p>
        </div>
      )}

      {/* Event Log */}
      <div className="mb-6">
        <h4 className="text-sm font-medium text-foreground mb-3">Event Log</h4>
        <div className="space-y-0">
          {task.events.map((event, index) => (
            <div key={index} className="flex items-start gap-3 relative">
              {/* Vertical line */}
              {index < task.events.length - 1 && (
                <div className="absolute left-[7px] top-[18px] w-px h-[calc(100%)] bg-border" />
              )}
              <div className="shrink-0 mt-0.5 z-10">{getEventIcon(event.type)}</div>
              <div className="flex-1 pb-4">
                <p className="text-sm text-foreground">{event.message}</p>
                <p className="text-xs text-muted-foreground">{formatTimestamp(event.timestamp)}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center gap-3 pt-2 border-t border-border">
        {task.status === 'failed' && (
          <button
            className={cn(
              'flex items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground',
              'hover:bg-primary/90 transition-colors'
            )}
          >
            <RotateCcw className="h-4 w-4" />
            Retry Task
          </button>
        )}
        {(task.status === 'active' || task.status === 'pending') && (
          <button
            className={cn(
              'flex items-center gap-2 rounded-md border border-destructive/50 bg-destructive/10 px-4 py-2.5 text-sm font-medium text-destructive',
              'hover:bg-destructive/20 transition-colors'
            )}
          >
            <XCircle className="h-4 w-4" />
            Cancel Task
          </button>
        )}
        <button
          onClick={onClose}
          className={cn(
            'flex items-center gap-2 rounded-md border border-border bg-secondary px-4 py-2.5 text-sm font-medium text-secondary-foreground',
            'hover:bg-secondary/80 transition-colors ml-auto'
          )}
        >
          Close
        </button>
      </div>
    </Modal>
  )
}
