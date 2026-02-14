import { useState, useMemo } from 'react'
import {
  Pill,
  TestTube,
  Package,
  Wrench,
  ArrowRight,
  Eye,
  XCircle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import StatusBadge from '@/components/common/StatusBadge'
import PriorityBadge from '@/components/common/PriorityBadge'
import EmptyState from '@/components/common/EmptyState'
import type { ExtendedTask } from './mockTasks'
import type { TaskStatus, TaskPriority } from '@/types/task.types'

interface TaskListProps {
  tasks: ExtendedTask[]
  activeTab: 'active' | 'pending' | 'completed' | 'failed'
  onTabChange: (tab: 'active' | 'pending' | 'completed' | 'failed') => void
  onViewTask: (task: ExtendedTask) => void
  counts: {
    active: number
    pending: number
    completed: number
    failed: number
  }
}

const TYPE_ICONS: Record<string, React.ReactNode> = {
  medication: <Pill className="h-3.5 w-3.5" />,
  lab_sample: <TestTube className="h-3.5 w-3.5" />,
  supplies: <Package className="h-3.5 w-3.5" />,
  equipment: <Wrench className="h-3.5 w-3.5" />,
}

const TYPE_ICON_COLORS: Record<string, string> = {
  medication: 'text-emerald-400',
  lab_sample: 'text-purple-400',
  supplies: 'text-blue-400',
  equipment: 'text-amber-400',
}

const TYPE_LABELS: Record<string, string> = {
  medication: 'Medication',
  lab_sample: 'Lab Sample',
  supplies: 'Supplies',
  equipment: 'Equipment',
}

const TAB_EMPTY_MESSAGES: Record<string, { title: string; description: string }> = {
  active: {
    title: 'No Active Tasks',
    description: 'There are no tasks currently in progress. Create a new task to get started.',
  },
  pending: {
    title: 'No Pending Tasks',
    description: 'All tasks have been assigned and started. Great job keeping the queue clear!',
  },
  completed: {
    title: 'No Completed Tasks',
    description: 'No tasks have been completed yet. Active tasks will appear here once finished.',
  },
  failed: {
    title: 'No Failed Tasks',
    description: 'No tasks have failed. Everything is running smoothly!',
  },
}

function mapStatusForBadge(status: string): TaskStatus {
  if (status === 'active') return 'in_progress'
  return status as TaskStatus
}

function mapPriorityForBadge(priority: string): TaskPriority {
  if (priority === 'critical') return 'urgent'
  return priority as TaskPriority
}

const PAGE_SIZE = 8

export default function TaskList({
  tasks,
  activeTab,
  onTabChange,
  onViewTask,
  counts,
}: TaskListProps) {
  const [currentPage, setCurrentPage] = useState(1)

  // Reset page when tab changes
  const handleTabChange = (tab: 'active' | 'pending' | 'completed' | 'failed') => {
    setCurrentPage(1)
    onTabChange(tab)
  }

  const tabs: { key: 'active' | 'pending' | 'completed' | 'failed'; label: string }[] = [
    { key: 'active', label: 'Active' },
    { key: 'pending', label: 'Pending' },
    { key: 'completed', label: 'Completed' },
    { key: 'failed', label: 'Failed' },
  ]

  const totalPages = Math.max(1, Math.ceil(tasks.length / PAGE_SIZE))
  const paginatedTasks = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE
    return tasks.slice(start, start + PAGE_SIZE)
  }, [tasks, currentPage])

  const startIndex = (currentPage - 1) * PAGE_SIZE + 1
  const endIndex = Math.min(currentPage * PAGE_SIZE, tasks.length)

  return (
    <div className="rounded-lg border border-border bg-card overflow-hidden">
      {/* Tab Bar */}
      <div className="flex items-center border-b border-border px-1">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => handleTabChange(tab.key)}
            className={cn(
              'relative flex items-center gap-2 px-4 py-3.5 text-sm font-medium transition-colors',
              activeTab === tab.key
                ? 'text-primary'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {tab.label}
            <span
              className={cn(
                'inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-xs font-semibold',
                activeTab === tab.key
                  ? 'bg-primary/15 text-primary'
                  : 'bg-secondary text-muted-foreground'
              )}
            >
              {counts[tab.key]}
            </span>
            {/* Active underline */}
            {activeTab === tab.key && (
              <div className="absolute bottom-0 left-2 right-2 h-0.5 bg-primary rounded-full" />
            )}
          </button>
        ))}
      </div>

      {/* Table */}
      {paginatedTasks.length === 0 ? (
        <EmptyState
          title={TAB_EMPTY_MESSAGES[activeTab].title}
          description={TAB_EMPTY_MESSAGES[activeTab].description}
          className="py-16"
        />
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border">
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Task ID
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Type
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Route
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Robot
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Priority
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Progress
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    ETA
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {paginatedTasks.map((task) => {
                  const progressColor =
                    task.progress >= 80
                      ? 'bg-success'
                      : task.progress >= 50
                        ? 'bg-primary'
                        : task.progress >= 25
                          ? 'bg-warning'
                          : 'bg-muted-foreground'

                  return (
                    <tr
                      key={task.id}
                      className="hover:bg-secondary/50 transition-colors cursor-pointer"
                      onClick={() => onViewTask(task)}
                    >
                      {/* Task ID */}
                      <td className="px-4 py-3">
                        <span className="text-sm font-medium text-foreground">{task.id}</span>
                      </td>

                      {/* Type */}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className={TYPE_ICON_COLORS[task.type]}>
                            {TYPE_ICONS[task.type]}
                          </span>
                          <span className="text-sm text-foreground">
                            {TYPE_LABELS[task.type]}
                          </span>
                        </div>
                      </td>

                      {/* Route */}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 text-sm">
                          <span className="text-muted-foreground truncate max-w-[90px]">
                            {task.pickupLocation}
                          </span>
                          <ArrowRight className="h-3 w-3 text-muted-foreground shrink-0" />
                          <span className="text-foreground truncate max-w-[90px]">
                            {task.deliveryLocation}
                          </span>
                        </div>
                      </td>

                      {/* Robot */}
                      <td className="px-4 py-3">
                        <span className="text-sm text-foreground">
                          {task.assignedRobot || (
                            <span className="text-muted-foreground italic">Unassigned</span>
                          )}
                        </span>
                      </td>

                      {/* Priority */}
                      <td className="px-4 py-3">
                        <PriorityBadge priority={mapPriorityForBadge(task.priority)} />
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3">
                        <StatusBadge status={mapStatusForBadge(task.status)} />
                      </td>

                      {/* Progress */}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 min-w-[80px]">
                          <div className="flex-1 h-1.5 rounded-full bg-secondary overflow-hidden">
                            <div
                              className={cn(
                                'h-full rounded-full transition-all duration-500',
                                progressColor
                              )}
                              style={{ width: `${task.progress}%` }}
                            />
                          </div>
                          <span className="text-xs text-muted-foreground w-8 text-right">
                            {task.progress}%
                          </span>
                        </div>
                      </td>

                      {/* ETA */}
                      <td className="px-4 py-3">
                        <span className="text-sm text-muted-foreground">
                          {task.estimatedTime ? `~${task.estimatedTime}m` : '--'}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3">
                        <div
                          className="flex items-center justify-end gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            onClick={() => onViewTask(task)}
                            className={cn(
                              'flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium',
                              'text-primary bg-primary/10 hover:bg-primary/20 transition-colors'
                            )}
                          >
                            <Eye className="h-3 w-3" />
                            View
                          </button>
                          {(task.status === 'active' || task.status === 'pending') && (
                            <button
                              className={cn(
                                'flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium',
                                'text-destructive bg-destructive/10 hover:bg-destructive/20 transition-colors'
                              )}
                            >
                              <XCircle className="h-3 w-3" />
                              Cancel
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="flex items-center justify-between px-4 py-3 border-t border-border">
            <span className="text-sm text-muted-foreground">
              Showing {startIndex} to {endIndex} of {tasks.length} tasks
            </span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className={cn(
                  'flex items-center justify-center h-8 w-8 rounded-md border border-border transition-colors',
                  currentPage === 1
                    ? 'text-muted-foreground/40 cursor-not-allowed'
                    : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
                )}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                <button
                  key={page}
                  onClick={() => setCurrentPage(page)}
                  className={cn(
                    'flex items-center justify-center h-8 w-8 rounded-md text-sm font-medium transition-colors',
                    currentPage === page
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
                  )}
                >
                  {page}
                </button>
              ))}
              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className={cn(
                  'flex items-center justify-center h-8 w-8 rounded-md border border-border transition-colors',
                  currentPage === totalPages
                    ? 'text-muted-foreground/40 cursor-not-allowed'
                    : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
                )}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
