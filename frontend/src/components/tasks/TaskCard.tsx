import {
  Pill,
  TestTube,
  Package,
  Wrench,
  ArrowRight,
  Bot,
  Clock,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import StatusBadge from '@/components/common/StatusBadge'
import PriorityBadge from '@/components/common/PriorityBadge'
import { formatTimeAgo } from '@/utils/formatting'
import type { ExtendedTask } from './mockTasks'
import type { TaskStatus, TaskPriority } from '@/types/task.types'

interface TaskCardProps {
  task: ExtendedTask
  onClick: (task: ExtendedTask) => void
}

const TYPE_ICONS: Record<string, React.ReactNode> = {
  medication: <Pill className="h-4 w-4" />,
  lab_sample: <TestTube className="h-4 w-4" />,
  supplies: <Package className="h-4 w-4" />,
  equipment: <Wrench className="h-4 w-4" />,
}

const TYPE_LABELS: Record<string, string> = {
  medication: 'Medication',
  lab_sample: 'Lab Sample',
  supplies: 'Supplies',
  equipment: 'Equipment',
}

const STRIPE_COLORS: Record<string, string> = {
  medication: 'bg-emerald-500',
  lab_sample: 'bg-purple-500',
  supplies: 'bg-blue-500',
  equipment: 'bg-amber-500',
}

const TYPE_BG: Record<string, string> = {
  medication: 'text-emerald-400 bg-emerald-400/15',
  lab_sample: 'text-purple-400 bg-purple-400/15',
  supplies: 'text-blue-400 bg-blue-400/15',
  equipment: 'text-amber-400 bg-amber-400/15',
}

function mapStatusForBadge(status: string): TaskStatus {
  if (status === 'active') return 'in_progress'
  return status as TaskStatus
}

function mapPriorityForBadge(priority: string): TaskPriority {
  if (priority === 'critical') return 'urgent'
  return priority as TaskPriority
}

export default function TaskCard({ task, onClick }: TaskCardProps) {
  const progressColor =
    task.progress >= 80
      ? 'bg-success'
      : task.progress >= 50
        ? 'bg-primary'
        : task.progress >= 25
          ? 'bg-warning'
          : 'bg-muted-foreground'

  return (
    <div
      onClick={() => onClick(task)}
      className={cn(
        'relative rounded-lg border border-border bg-card overflow-hidden cursor-pointer',
        'hover:border-primary/40 hover:shadow-lg hover:shadow-primary/5 transition-all duration-200',
        'group'
      )}
    >
      {/* Color stripe at top */}
      <div className={cn('h-1 w-full', STRIPE_COLORS[task.type])} />

      <div className="p-4">
        {/* Header: Type icon + Task ID */}
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2.5">
            <div
              className={cn(
                'flex items-center justify-center h-8 w-8 rounded-md',
                TYPE_BG[task.type]
              )}
            >
              {TYPE_ICONS[task.type]}
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">{task.id}</p>
              <p className="text-xs text-muted-foreground">{TYPE_LABELS[task.type]}</p>
            </div>
          </div>
        </div>

        {/* Route: From -> To */}
        <div className="flex items-center gap-2 mb-3 text-sm">
          <span className="text-muted-foreground truncate max-w-[100px]">
            {task.pickupLocation}
          </span>
          <ArrowRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
          <span className="text-foreground truncate max-w-[100px] font-medium">
            {task.deliveryLocation}
          </span>
        </div>

        {/* Robot Assignment */}
        <div className="flex items-center gap-1.5 mb-3">
          <Bot className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="text-xs text-muted-foreground">
            {task.assignedRobot || 'Unassigned'}
          </span>
        </div>

        {/* Badges */}
        <div className="flex items-center gap-2 mb-3">
          <PriorityBadge priority={mapPriorityForBadge(task.priority)} />
          <StatusBadge status={mapStatusForBadge(task.status)} />
        </div>

        {/* Progress Bar */}
        <div className="mb-3">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs text-muted-foreground">Progress</span>
            <span className="text-xs font-medium text-foreground">{task.progress}%</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-secondary overflow-hidden">
            <div
              className={cn('h-full rounded-full transition-all duration-500', progressColor)}
              style={{ width: `${task.progress}%` }}
            />
          </div>
        </div>

        {/* Created time */}
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Clock className="h-3 w-3" />
          <span>{formatTimeAgo(task.createdAt)}</span>
        </div>
      </div>
    </div>
  )
}
