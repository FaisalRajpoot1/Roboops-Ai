import { useState, useCallback, useEffect } from 'react'
import {
  Pill,
  TestTube,
  Package,
  Wrench,
  Bot,
  ArrowRight,
  Clock,
  GripVertical,
  CheckCircle2,
  AlertCircle,
  MessageSquare,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import PriorityBadge from '@/components/common/PriorityBadge'
import StatusBadge from '@/components/common/StatusBadge'
import TaskComments from '@/components/tasks/TaskComments'
import { useAppSelector } from '@/store/hooks'
import { formatTimeAgo } from '@/utils/formatting'
import api from '@/services/api'
import type { ExtendedTask } from './mockTasks'
import type { TaskPriority, TaskStatus } from '@/types/task.types'

interface DragDropTaskBoardProps {
  tasks: ExtendedTask[]
  onTaskUpdated?: () => void
}

const TYPE_ICONS: Record<string, React.ReactNode> = {
  medication: <Pill className="h-3.5 w-3.5" />,
  lab_sample: <TestTube className="h-3.5 w-3.5" />,
  supplies: <Package className="h-3.5 w-3.5" />,
  equipment: <Wrench className="h-3.5 w-3.5" />,
}

const TYPE_BG: Record<string, string> = {
  medication: 'text-emerald-400 bg-emerald-400/15',
  lab_sample: 'text-purple-400 bg-purple-400/15',
  supplies: 'text-blue-400 bg-blue-400/15',
  equipment: 'text-amber-400 bg-amber-400/15',
}

const STRIPE_COLORS: Record<string, string> = {
  medication: 'bg-emerald-500',
  lab_sample: 'bg-purple-500',
  supplies: 'bg-blue-500',
  equipment: 'bg-amber-500',
}

function mapPriorityForBadge(priority: string): TaskPriority {
  if (priority === 'critical') return 'urgent'
  return priority as TaskPriority
}

function mapStatusForBadge(status: string): TaskStatus {
  if (status === 'active') return 'in_progress'
  return status as TaskStatus
}

interface DragTaskCardProps {
  task: ExtendedTask
  isDragging: boolean
  onDragStart: (e: React.DragEvent, taskId: string) => void
  expandedComments: string | null
  onToggleComments: (taskId: string) => void
  commentCounts: Map<string, number>
}

function DragTaskCard({ task, isDragging, onDragStart, expandedComments, onToggleComments, commentCounts }: DragTaskCardProps) {
  const commentCount = commentCounts.get(task.id) ?? 0
  const isExpanded = expandedComments === task.id

  return (
    <div
      className={cn(
        'relative rounded-lg border border-border bg-card overflow-hidden transition-all duration-200',
        'hover:border-primary/40 hover:shadow-lg hover:shadow-primary/5',
        'group select-none',
        isDragging && 'opacity-40 scale-95'
      )}
    >
      <div
        draggable
        onDragStart={(e) => onDragStart(e, task.id)}
        className="cursor-grab active:cursor-grabbing"
      >
        <div className={cn('h-0.5 w-full', STRIPE_COLORS[task.type])} />
        <div className="p-3">
          {/* Header */}
          <div className="flex items-center gap-2 mb-2">
            <GripVertical className="h-3.5 w-3.5 text-muted-foreground/50 shrink-0" />
            <div
              className={cn(
                'flex items-center justify-center h-6 w-6 rounded-md',
                TYPE_BG[task.type]
              )}
            >
              {TYPE_ICONS[task.type]}
            </div>
            <span className="text-xs font-semibold text-foreground truncate flex-1">{task.id}</span>
            <PriorityBadge priority={mapPriorityForBadge(task.priority)} />
          </div>

          {/* Route */}
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-2">
            <span className="truncate max-w-[80px]">{task.pickupLocation}</span>
            <ArrowRight className="h-3 w-3 shrink-0" />
            <span className="truncate max-w-[80px] text-foreground font-medium">{task.deliveryLocation}</span>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                <Clock className="h-3 w-3" />
                {task.estimatedTime ? `~${task.estimatedTime}m` : 'N/A'}
              </div>
              {/* Comment count badge */}
              <button
                onClick={(e) => { e.stopPropagation(); onToggleComments(task.id) }}
                className={cn(
                  'flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] transition-colors',
                  isExpanded
                    ? 'bg-primary/20 text-primary'
                    : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
                )}
                title="Toggle comments"
              >
                <MessageSquare className="h-3 w-3" />
                {commentCount > 0 && <span className="font-medium">{commentCount}</span>}
              </button>
            </div>
            <StatusBadge status={mapStatusForBadge(task.status)} />
          </div>
        </div>
      </div>

      {/* Expandable Comments Section */}
      {isExpanded && (
        <div className="px-3 pb-3 pt-1 border-t border-border bg-secondary/20 animate-slide-up">
          <TaskComments taskId={task.id} />
        </div>
      )}
    </div>
  )
}

export default function DragDropTaskBoard({ tasks, onTaskUpdated }: DragDropTaskBoardProps) {
  const robots = useAppSelector((state) => state.robots.robots)
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null)
  const [dropTargetId, setDropTargetId] = useState<string | null>(null)
  const [assigning, setAssigning] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [expandedComments, setExpandedComments] = useState<string | null>(null)
  const [commentCounts, setCommentCounts] = useState<Map<string, number>>(new Map())

  // Fetch comment counts for visible tasks
  useEffect(() => {
    const fetchCounts = async () => {
      const counts = new Map<string, number>()
      const taskIds = tasks.map((t) => t.id).slice(0, 30) // limit to avoid too many requests
      await Promise.allSettled(
        taskIds.map(async (id) => {
          try {
            const res = await api.get(`/tasks/${id}/comments`)
            const data = res.data.data as Array<unknown>
            if (data && data.length > 0) {
              counts.set(id, data.length)
            }
          } catch {
            // ignore
          }
        })
      )
      setCommentCounts(counts)
    }
    if (tasks.length > 0) fetchCounts()
  }, [tasks])

  const handleToggleComments = useCallback((taskId: string) => {
    setExpandedComments((prev) => (prev === taskId ? null : taskId))
  }, [])

  // Unassigned tasks: pending with no robot assigned
  const unassignedTasks = tasks.filter(
    (t) =>
      (t.status === 'pending' || t.status === 'assigned') &&
      !t.assignedRobot
  )

  // Tasks grouped by robot
  const tasksByRobot = new Map<string, ExtendedTask[]>()
  for (const robot of robots) {
    tasksByRobot.set(
      robot.id,
      tasks.filter(
        (t) =>
          (t.assignedRobot === robot.id ||
            t.assignedRobot === robot.name) &&
          t.status !== 'completed' &&
          t.status !== 'failed' &&
          t.status !== 'cancelled'
      )
    )
  }

  const handleDragStart = useCallback((e: React.DragEvent, taskId: string) => {
    setDraggedTaskId(taskId)
    e.dataTransfer.setData('text/plain', taskId)
    e.dataTransfer.effectAllowed = 'move'
  }, [])

  const handleDragOver = useCallback((e: React.DragEvent, robotId: string) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    setDropTargetId(robotId)
  }, [])

  const handleDragLeave = useCallback(() => {
    setDropTargetId(null)
  }, [])

  const handleDrop = useCallback(
    async (e: React.DragEvent, robotId: string) => {
      e.preventDefault()
      setDropTargetId(null)
      setDraggedTaskId(null)

      const taskId = e.dataTransfer.getData('text/plain')
      if (!taskId) return

      setAssigning(taskId)
      setFeedback(null)

      try {
        await api.post(`/tasks/${taskId}/assign`, { robotId })
        const robot = robots.find((r) => r.id === robotId)
        setFeedback({
          type: 'success',
          message: `Task ${taskId} assigned to ${robot?.name ?? robotId}`,
        })
        onTaskUpdated?.()
      } catch (err: any) {
        const message =
          err?.response?.data?.message || 'Failed to assign task'
        setFeedback({ type: 'error', message })
      } finally {
        setAssigning(null)
        setTimeout(() => setFeedback(null), 4000)
      }
    },
    [robots, onTaskUpdated]
  )

  const handleDragEnd = useCallback(() => {
    setDraggedTaskId(null)
    setDropTargetId(null)
  }, [])

  return (
    <div className="space-y-4">
      {/* Feedback */}
      {feedback && (
        <div
          className={cn(
            'flex items-center gap-2 px-4 py-3 rounded-lg text-sm font-medium animate-slide-up',
            feedback.type === 'success'
              ? 'bg-green-500/10 text-green-400 border border-green-500/20'
              : 'bg-red-500/10 text-red-400 border border-red-500/20'
          )}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          {feedback.message}
        </div>
      )}

      {/* Board */}
      <div className="flex gap-4 overflow-x-auto pb-4">
        {/* Unassigned Column */}
        <div className="min-w-[280px] max-w-[320px] flex-shrink-0">
          <div className="rounded-lg border border-border bg-card/50">
            <div className="p-3 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="h-2 w-2 rounded-full bg-warning animate-pulse" />
                <h3 className="text-sm font-semibold text-foreground">Unassigned</h3>
              </div>
              <span className="text-xs font-medium text-muted-foreground bg-secondary px-2 py-0.5 rounded-full">
                {unassignedTasks.length}
              </span>
            </div>
            <div className="p-2 space-y-2 min-h-[200px] max-h-[600px] overflow-y-auto">
              {unassignedTasks.length === 0 ? (
                <div className="py-8 text-center">
                  <p className="text-xs text-muted-foreground">No unassigned tasks</p>
                </div>
              ) : (
                unassignedTasks.map((task) => (
                  <DragTaskCard
                    key={task.id}
                    task={task}
                    isDragging={draggedTaskId === task.id}
                    onDragStart={handleDragStart}
                    expandedComments={expandedComments}
                    onToggleComments={handleToggleComments}
                    commentCounts={commentCounts}
                  />
                ))
              )}
            </div>
          </div>
        </div>

        {/* Robot Columns */}
        {robots.map((robot) => {
          const robotTasks = tasksByRobot.get(robot.id) ?? []
          const isDropTarget = dropTargetId === robot.id
          const isAvailable = robot.status !== 'error' && robot.status !== 'offline'

          return (
            <div
              key={robot.id}
              className="min-w-[280px] max-w-[320px] flex-shrink-0"
              onDragOver={isAvailable ? (e) => handleDragOver(e, robot.id) : undefined}
              onDragLeave={handleDragLeave}
              onDrop={isAvailable ? (e) => handleDrop(e, robot.id) : undefined}
              onDragEnd={handleDragEnd}
            >
              <div
                className={cn(
                  'rounded-lg border bg-card/50 transition-all duration-200',
                  isDropTarget
                    ? 'border-primary shadow-lg shadow-primary/10 ring-2 ring-primary/20'
                    : 'border-border',
                  !isAvailable && 'opacity-50'
                )}
              >
                {/* Robot Column Header */}
                <div className="p-3 border-b border-border">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Bot className="h-4 w-4 text-muted-foreground" />
                      <h3 className="text-sm font-semibold text-foreground">{robot.name}</h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={robot.status} />
                      <span className="text-xs font-medium text-muted-foreground bg-secondary px-2 py-0.5 rounded-full">
                        {robotTasks.length}
                      </span>
                    </div>
                  </div>
                  <div className="mt-1 text-[10px] text-muted-foreground">
                    Battery: {Math.round(robot.battery)}%
                  </div>
                </div>

                {/* Drop Zone */}
                <div
                  className={cn(
                    'p-2 space-y-2 min-h-[200px] max-h-[600px] overflow-y-auto transition-colors',
                    isDropTarget && 'bg-primary/5'
                  )}
                >
                  {isDropTarget && draggedTaskId && (
                    <div className="border-2 border-dashed border-primary/40 rounded-lg p-4 text-center animate-pulse">
                      <p className="text-xs text-primary font-medium">Drop to assign</p>
                    </div>
                  )}

                  {robotTasks.length === 0 && !isDropTarget ? (
                    <div className="py-8 text-center">
                      <p className="text-xs text-muted-foreground">
                        {isAvailable ? 'Drop tasks here' : 'Robot unavailable'}
                      </p>
                    </div>
                  ) : (
                    robotTasks.map((task) => (
                      <DragTaskCard
                        key={task.id}
                        task={task}
                        isDragging={draggedTaskId === task.id}
                        onDragStart={handleDragStart}
                      />
                    ))
                  )}

                  {assigning && (
                    <div className="flex items-center justify-center py-4">
                      <div className="text-xs text-muted-foreground animate-pulse">
                        Assigning...
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
