import { cn } from '@/lib/utils'
import { useAppSelector } from '@/store/hooks'
import PriorityBadge from '@/components/common/PriorityBadge'
import type { TaskPriority } from '@/types/task.types'
import {
  Pill,
  TestTube,
  Package,
  Wrench,
  ArrowRight,
  ChevronRight,
  ClipboardList,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

type TaskType = 'medication' | 'lab_sample' | 'supplies' | 'equipment'

const TASK_TYPE_CONFIG: Record<TaskType, { icon: LucideIcon; color: string; bg: string }> = {
  medication: { icon: Pill, color: 'text-pink-400', bg: 'bg-pink-500/10' },
  lab_sample: { icon: TestTube, color: 'text-purple-400', bg: 'bg-purple-500/10' },
  supplies: { icon: Package, color: 'text-blue-400', bg: 'bg-blue-500/10' },
  equipment: { icon: Wrench, color: 'text-orange-400', bg: 'bg-orange-500/10' },
}

const DEFAULT_TYPE_CONFIG = { icon: ClipboardList, color: 'text-gray-400', bg: 'bg-gray-500/10' }

export default function TaskQueue() {
  const tasks = useAppSelector((state) => state.tasks.tasks)

  // Show active/in-progress tasks, plus pending ones, up to 5
  const queueTasks = tasks
    .filter((t) => t.status === 'active' || t.status === 'in_progress' || t.status === 'pending' || t.status === 'assigned')
    .slice(0, 5)

  return (
    <div className="rounded-lg border border-border bg-card animate-slide-up" style={{ animationDelay: '100ms' }}>
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-foreground">Active Tasks</h3>
          <span className="flex items-center justify-center h-5 min-w-[20px] px-1.5 rounded-full bg-primary/15 text-primary text-[10px] font-bold">
            {queueTasks.length}
          </span>
        </div>
        <button className="flex items-center gap-1 text-xs text-primary hover:text-primary/80 transition-colors">
          View All
          <ChevronRight className="h-3 w-3" />
        </button>
      </div>

      {/* Task list */}
      <div className="divide-y divide-border">
        {queueTasks.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <p className="text-xs text-muted-foreground">No active tasks</p>
          </div>
        ) : (
          queueTasks.map((task) => {
            const taskType = (task as any).type as TaskType | undefined
            const typeConfig = taskType && TASK_TYPE_CONFIG[taskType]
              ? TASK_TYPE_CONFIG[taskType]
              : DEFAULT_TYPE_CONFIG
            const TypeIcon = typeConfig.icon

            const pickup = (task as any).pickupLocation || 'Origin'
            const delivery = (task as any).deliveryLocation || 'Destination'
            const priority: TaskPriority = (task as any).priority || 'medium'
            const progress = (task as any).progress ?? 0
            const robotName = (task as any).assignedRobotName || (task as any).assignedRobot || 'Unassigned'

            return (
              <div
                key={task.id}
                className={cn(
                  'px-4 py-3 transition-colors hover:bg-secondary/30',
                  priority === 'urgent' && 'border-l-2 border-l-red-500'
                )}
              >
                <div className="flex items-start gap-3">
                  {/* Type icon */}
                  <div
                    className={cn(
                      'flex items-center justify-center h-8 w-8 rounded-md shrink-0 mt-0.5',
                      typeConfig.bg
                    )}
                  >
                    <TypeIcon className={cn('h-4 w-4', typeConfig.color)} />
                  </div>

                  {/* Task details */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-mono text-muted-foreground">
                          {task.id}
                        </span>
                        <PriorityBadge priority={priority} className="text-[10px] px-1.5 py-0" />
                      </div>
                    </div>

                    {/* Route */}
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <span className="text-xs text-foreground truncate">{pickup}</span>
                      <ArrowRight className="h-3 w-3 text-muted-foreground shrink-0" />
                      <span className="text-xs text-foreground truncate">{delivery}</span>
                    </div>

                    {/* Assigned robot and progress */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] text-muted-foreground">
                        {robotName}
                      </span>

                      {/* Progress bar */}
                      <div className="flex items-center gap-2 flex-1 max-w-[140px]">
                        <div className="flex-1 h-1.5 rounded-full bg-secondary overflow-hidden">
                          <div
                            className={cn(
                              'h-full rounded-full transition-all duration-700 ease-out progress-bar-shimmer',
                              progress > 0 ? 'bg-primary' : 'bg-transparent'
                            )}
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-medium text-muted-foreground tabular-nums w-7 text-right">
                          {progress}%
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
