import { cn } from '@/lib/utils'
import type { TaskPriority } from '@/types/task.types'

const priorityStyles: Record<TaskPriority, string> = {
  low: 'bg-gray-500/15 text-gray-400 border-gray-500/30',
  medium: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
  high: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
  urgent: 'bg-red-500/15 text-red-400 border-red-500/30 animate-pulse',
}

const priorityLabels: Record<TaskPriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
}

interface PriorityBadgeProps {
  priority: TaskPriority
  className?: string
}

export default function PriorityBadge({ priority, className }: PriorityBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border',
        priorityStyles[priority],
        className
      )}
    >
      {priorityLabels[priority]}
    </span>
  )
}
