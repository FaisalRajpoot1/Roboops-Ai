import { cn } from '@/lib/utils'
import type { RobotStatus } from '@/types/robot.types'
import type { TaskStatus } from '@/types/task.types'

type BadgeStatus = RobotStatus | TaskStatus

const statusStyles: Record<string, string> = {
  active: 'bg-success/15 text-success border-success/30',
  idle: 'bg-warning/15 text-warning border-warning/30',
  charging: 'bg-info/15 text-info border-info/30',
  error: 'bg-destructive/15 text-destructive border-destructive/30',
  offline: 'bg-muted text-muted-foreground border-border',
  pending: 'bg-warning/15 text-warning border-warning/30',
  assigned: 'bg-info/15 text-info border-info/30',
  in_progress: 'bg-success/15 text-success border-success/30',
  completed: 'bg-success/15 text-success border-success/30',
  failed: 'bg-destructive/15 text-destructive border-destructive/30',
  cancelled: 'bg-muted text-muted-foreground border-border',
}

const statusLabels: Record<string, string> = {
  active: 'Active',
  idle: 'Idle',
  charging: 'Charging',
  error: 'Error',
  offline: 'Offline',
  pending: 'Pending',
  assigned: 'Assigned',
  in_progress: 'In Progress',
  completed: 'Completed',
  failed: 'Failed',
  cancelled: 'Cancelled',
}

/** Statuses that should have a pulse animation on the dot */
const pulseStatuses = new Set(['active', 'in_progress', 'error'])

interface StatusBadgeProps {
  status: BadgeStatus
  className?: string
  showDot?: boolean
}

export default function StatusBadge({ status, className, showDot = true }: StatusBadgeProps) {
  const shouldPulse = pulseStatuses.has(status)

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border transition-all duration-300',
        statusStyles[status] || 'bg-muted text-muted-foreground border-border',
        className
      )}
    >
      {showDot && (
        <span
          className={cn(
            'h-1.5 w-1.5 rounded-full bg-current',
            shouldPulse && 'animate-live-pulse'
          )}
        />
      )}
      {statusLabels[status] || status}
    </span>
  )
}
