import { useState, useCallback } from 'react'
import { Brain, Loader2, Trophy, ArrowUp, CheckCircle2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAppSelector } from '@/store/hooks'
import api from '@/services/api'

// ── Types ─────────────────────────────────────────────────────────────────

interface PrioritizedTask {
  taskId: string
  rank: number
  score: number
  reasoning: string
}

// ── Helpers ───────────────────────────────────────────────────────────────

function getRankBadge(rank: number): { bg: string; text: string; label: string } {
  switch (rank) {
    case 1:
      return { bg: 'bg-yellow-500/15 border-yellow-500/30', text: 'text-yellow-400', label: '#1' }
    case 2:
      return { bg: 'bg-gray-400/15 border-gray-400/30', text: 'text-gray-300', label: '#2' }
    case 3:
      return { bg: 'bg-amber-600/15 border-amber-600/30', text: 'text-amber-500', label: '#3' }
    default:
      return { bg: 'bg-secondary border-border', text: 'text-muted-foreground', label: `#${rank}` }
  }
}

function getTaskTypeIcon(type: string): string {
  switch (type) {
    case 'medication':
      return 'Rx'
    case 'lab_sample':
      return 'Lab'
    case 'equipment':
      return 'Eq'
    case 'supplies':
      return 'Sup'
    default:
      return '?'
  }
}

function getPriorityColor(priority: string): string {
  switch (priority) {
    case 'urgent':
      return 'bg-red-500/15 text-red-400 border-red-500/20'
    case 'high':
      return 'bg-orange-500/15 text-orange-400 border-orange-500/20'
    case 'medium':
      return 'bg-yellow-500/15 text-yellow-400 border-yellow-500/20'
    case 'low':
      return 'bg-green-500/15 text-green-400 border-green-500/20'
    default:
      return 'bg-secondary text-muted-foreground border-border'
  }
}

// ── Component ─────────────────────────────────────────────────────────────

export default function TaskPrioritizer() {
  const tasks = useAppSelector((state) => state.tasks.tasks)
  const [results, setResults] = useState<PrioritizedTask[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [autoPrioritize, setAutoPrioritize] = useState(false)

  const pendingTasks = tasks.filter(
    (t) => t.status === 'pending' || t.status === 'assigned' || t.status === 'in_progress'
  )

  const analyzeQueue = useCallback(async () => {
    if (pendingTasks.length === 0) return
    setLoading(true)
    setError(null)
    try {
      const response = await api.post('/tasks/prioritize', {
        taskIds: pendingTasks.map((t) => t.id),
      })
      const data = response.data?.data ?? response.data
      if (Array.isArray(data)) {
        setResults(data)
      }
    } catch (err) {
      console.error('Failed to prioritize tasks:', err)
      setError('Failed to analyze task queue')
    } finally {
      setLoading(false)
    }
  }, [pendingTasks])

  // Find task details for a prioritized result
  const getTaskDetails = (taskId: string) =>
    tasks.find((t) => t.id === taskId)

  return (
    <div className="rounded-lg border border-border bg-card overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border/50 bg-secondary/30">
        <div className="flex items-center gap-2">
          <Brain className="h-4 w-4 text-purple-400" />
          <span className="text-sm font-semibold text-foreground">
            AI Task Prioritizer
          </span>
          {pendingTasks.length > 0 && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/15 text-primary font-medium">
              {pendingTasks.length} tasks
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={autoPrioritize}
              onChange={(e) => setAutoPrioritize(e.target.checked)}
              className="h-3 w-3 rounded border-border accent-primary"
            />
            <span className="text-[10px] text-muted-foreground">Auto</span>
          </label>
          <button
            onClick={analyzeQueue}
            disabled={loading || pendingTasks.length === 0}
            className={cn(
              'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all duration-150 border',
              loading || pendingTasks.length === 0
                ? 'opacity-50 cursor-not-allowed bg-secondary text-muted-foreground border-border'
                : 'bg-purple-500/10 text-purple-400 border-purple-500/20 hover:bg-purple-500/20 hover:border-purple-500/40'
            )}
          >
            {loading ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <ArrowUp className="h-3 w-3" />
            )}
            {loading ? 'Analyzing...' : 'Analyze Queue'}
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="p-3">
        {/* Loading skeleton */}
        {loading && (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="flex items-center gap-3 p-2.5 rounded-md bg-secondary/30 animate-pulse"
              >
                <div className="h-8 w-8 rounded-md bg-secondary" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 w-32 rounded bg-secondary" />
                  <div className="h-2 w-48 rounded bg-secondary" />
                </div>
                <div className="h-6 w-16 rounded bg-secondary" />
              </div>
            ))}
          </div>
        )}

        {/* Error */}
        {error && !loading && (
          <div className="text-center py-4">
            <p className="text-xs text-red-400">{error}</p>
          </div>
        )}

        {/* Empty state */}
        {!loading && !error && results.length === 0 && (
          <div className="text-center py-6">
            <Brain className="h-8 w-8 text-muted-foreground/50 mx-auto mb-2" />
            <p className="text-xs text-muted-foreground">
              {pendingTasks.length === 0
                ? 'No pending tasks to prioritize'
                : 'Click "Analyze Queue" to rank tasks by urgency'}
            </p>
          </div>
        )}

        {/* Results */}
        {!loading && results.length > 0 && (
          <div className="space-y-1.5">
            {results.map((result) => {
              const task = getTaskDetails(result.taskId)
              const badge = getRankBadge(result.rank)

              return (
                <div
                  key={result.taskId}
                  className="flex items-start gap-2.5 p-2.5 rounded-md bg-secondary/20 hover:bg-secondary/40 transition-colors"
                >
                  {/* Rank badge */}
                  <div
                    className={cn(
                      'flex items-center justify-center h-8 w-8 rounded-md border text-xs font-bold shrink-0',
                      badge.bg,
                      badge.text
                    )}
                  >
                    {result.rank <= 3 ? (
                      <Trophy className="h-3.5 w-3.5" />
                    ) : (
                      badge.label
                    )}
                  </div>

                  {/* Task info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      {/* Task type */}
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-primary/10 text-primary">
                        {task ? getTaskTypeIcon(task.type) : '?'}
                      </span>
                      <span className="text-xs font-medium text-foreground truncate">
                        {task
                          ? `${task.type.replace('_', ' ')} - ${task.deliveryLocation}`
                          : result.taskId}
                      </span>
                      {/* Priority badge */}
                      {task && (
                        <span
                          className={cn(
                            'text-[9px] font-semibold px-1.5 py-0.5 rounded-full border uppercase',
                            getPriorityColor(task.priority)
                          )}
                        >
                          {task.priority}
                        </span>
                      )}
                    </div>

                    {/* Score bar */}
                    <div className="flex items-center gap-2 mb-1">
                      <div className="flex-1 h-1.5 rounded-full bg-secondary overflow-hidden">
                        <div
                          className={cn(
                            'h-full rounded-full transition-all duration-500',
                            result.score >= 70
                              ? 'bg-red-500'
                              : result.score >= 40
                                ? 'bg-yellow-500'
                                : 'bg-green-500'
                          )}
                          style={{ width: `${result.score}%` }}
                        />
                      </div>
                      <span className="text-[10px] font-mono text-muted-foreground w-8 text-right">
                        {result.score}
                      </span>
                    </div>

                    {/* Reasoning */}
                    <p className="text-[10px] text-muted-foreground leading-relaxed">
                      {result.reasoning}
                    </p>
                  </div>
                </div>
              )
            })}

            {/* Summary */}
            <div className="flex items-center gap-1.5 pt-2 border-t border-border/50">
              <CheckCircle2 className="h-3 w-3 text-green-400" />
              <span className="text-[10px] text-muted-foreground">
                {results.length} tasks ranked by AI urgency analysis
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
