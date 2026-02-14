import { useState, useCallback } from 'react'
import {
  Brain,
  Send,
  CheckCircle2,
  Edit3,
  X,
  Pill,
  TestTube,
  Package,
  Wrench,
  ArrowRight,
  Sparkles,
  History,
  AlertCircle,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import PriorityBadge from '@/components/common/PriorityBadge'
import LoadingSpinner from '@/components/common/LoadingSpinner'
import api from '@/services/api'
import type { TaskPriority } from '@/types/task.types'

interface ParsedTask {
  type: 'medication' | 'lab_sample' | 'supplies' | 'equipment'
  priority: 'low' | 'medium' | 'high' | 'urgent'
  pickupLocation: string
  deliveryLocation: string
  specialInstructions: string
  confidence: number
}

const TYPE_ICONS: Record<string, React.ReactNode> = {
  medication: <Pill className="h-4 w-4 text-emerald-400" />,
  lab_sample: <TestTube className="h-4 w-4 text-purple-400" />,
  supplies: <Package className="h-4 w-4 text-blue-400" />,
  equipment: <Wrench className="h-4 w-4 text-amber-400" />,
}

const TYPE_LABELS: Record<string, string> = {
  medication: 'Medication',
  lab_sample: 'Lab Sample',
  supplies: 'Supplies',
  equipment: 'Equipment',
}

const EXAMPLE_PROMPTS = [
  'Deliver medication to Room 105',
  'Pick up lab samples from Room 108',
  'Restock supplies in Nurse Station',
  'Transport equipment to Operating Room',
  'Urgent medicine to Emergency Ward',
]

export default function NLTaskCreator() {
  const [input, setInput] = useState('')
  const [parsing, setParsing] = useState(false)
  const [creating, setCreating] = useState(false)
  const [parsed, setParsed] = useState<ParsedTask | null>(null)
  const [editing, setEditing] = useState(false)
  const [editedTask, setEditedTask] = useState<ParsedTask | null>(null)
  const [recentCommands, setRecentCommands] = useState<string[]>([])
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [showExamples, setShowExamples] = useState(false)

  const handleParse = useCallback(async () => {
    if (!input.trim()) return

    setParsing(true)
    setParsed(null)
    setEditing(false)
    setFeedback(null)

    try {
      const res = await api.post('/ai/parse-task', { command: input.trim() })
      const data = res.data?.data ?? res.data
      setParsed(data)
      setEditedTask(data)

      // Add to recent commands
      setRecentCommands((prev) => {
        const newCommands = [input.trim(), ...prev.filter((c) => c !== input.trim())]
        return newCommands.slice(0, 5)
      })
    } catch (err) {
      console.error('Failed to parse command:', err)
      setFeedback({ type: 'error', message: 'Failed to parse command. Please try again.' })
    } finally {
      setParsing(false)
    }
  }, [input])

  const handleCreate = useCallback(async () => {
    const taskData = editing ? editedTask : parsed
    if (!taskData) return

    setCreating(true)
    setFeedback(null)

    try {
      await api.post('/tasks', {
        type: taskData.type,
        priority: taskData.priority,
        pickupLocation: taskData.pickupLocation,
        deliveryLocation: taskData.deliveryLocation,
        specialInstructions: taskData.specialInstructions,
      })

      setFeedback({ type: 'success', message: 'Task created successfully!' })
      setParsed(null)
      setEditedTask(null)
      setEditing(false)
      setInput('')

      setTimeout(() => setFeedback(null), 4000)
    } catch (err: any) {
      const message = err?.response?.data?.message || 'Failed to create task'
      setFeedback({ type: 'error', message })
    } finally {
      setCreating(false)
    }
  }, [parsed, editedTask, editing])

  const handleReset = useCallback(() => {
    setParsed(null)
    setEditedTask(null)
    setEditing(false)
    setFeedback(null)
  }, [])

  const handleExampleClick = useCallback((example: string) => {
    setInput(example)
    setShowExamples(false)
  }, [])

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        handleParse()
      }
    },
    [handleParse]
  )

  return (
    <div className="rounded-lg border border-border bg-card overflow-hidden">
      <div className="p-4">
        {/* Input Row */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Brain className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-primary" />
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              onFocus={() => setShowExamples(true)}
              placeholder="Create task with AI... (e.g., 'Send medicine to Room 302')"
              className={cn(
                'w-full pl-10 pr-4 py-2.5 rounded-lg text-sm',
                'bg-secondary border border-border text-foreground',
                'placeholder:text-muted-foreground',
                'focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50',
                'transition-all'
              )}
              disabled={parsing}
            />
          </div>
          <button
            onClick={handleParse}
            disabled={!input.trim() || parsing}
            className={cn(
              'flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-all',
              'bg-primary text-primary-foreground',
              'hover:bg-primary/90',
              'disabled:opacity-40 disabled:cursor-not-allowed'
            )}
          >
            {parsing ? (
              <LoadingSpinner size="sm" variant="spinner" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            Parse
          </button>
        </div>

        {/* Example Prompts */}
        {showExamples && !parsed && (
          <div className="mt-3 flex flex-wrap gap-2">
            {EXAMPLE_PROMPTS.map((example) => (
              <button
                key={example}
                onClick={() => handleExampleClick(example)}
                className={cn(
                  'px-3 py-1.5 rounded-full text-xs font-medium transition-all',
                  'bg-secondary text-muted-foreground border border-border',
                  'hover:text-foreground hover:border-primary/30 hover:bg-primary/5'
                )}
              >
                {example}
              </button>
            ))}
          </div>
        )}

        {/* Recent Commands */}
        {recentCommands.length > 0 && !parsed && !showExamples && (
          <div className="mt-3">
            <div className="flex items-center gap-1.5 mb-2">
              <History className="h-3 w-3 text-muted-foreground" />
              <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium">Recent</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {recentCommands.map((cmd, i) => (
                <button
                  key={i}
                  onClick={() => { setInput(cmd); setShowExamples(false) }}
                  className={cn(
                    'px-3 py-1 rounded-full text-xs',
                    'bg-secondary/50 text-muted-foreground border border-border',
                    'hover:text-foreground hover:bg-secondary transition-colors'
                  )}
                >
                  {cmd}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Feedback */}
        {feedback && (
          <div
            className={cn(
              'mt-3 flex items-center gap-2 px-3 py-2 rounded-lg text-sm animate-slide-up',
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

        {/* Parsed Result */}
        {parsed && (
          <div className="mt-4 rounded-lg border border-primary/20 bg-primary/5 p-4 animate-slide-up">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                <span className="text-sm font-semibold text-foreground">Parsed Task</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium">
                  {Math.round((editing ? editedTask?.confidence ?? 0 : parsed.confidence) * 100)}% confidence
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => { setEditing(!editing); if (!editing && parsed) setEditedTask({ ...parsed }) }}
                  className={cn(
                    'flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-colors',
                    editing
                      ? 'bg-primary/20 text-primary'
                      : 'bg-secondary text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Edit3 className="h-3 w-3" />
                  {editing ? 'Editing' : 'Edit'}
                </button>
                <button
                  onClick={handleReset}
                  className="flex items-center justify-center h-7 w-7 rounded-md bg-secondary text-muted-foreground hover:text-foreground transition-colors"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {editing && editedTask ? (
              /* Editable Fields */
              <div className="grid grid-cols-2 gap-3 mb-4">
                <div>
                  <label className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium mb-1 block">Type</label>
                  <select
                    value={editedTask.type}
                    onChange={(e) => setEditedTask({ ...editedTask, type: e.target.value as ParsedTask['type'] })}
                    className="w-full rounded-md bg-secondary border border-border text-foreground text-sm px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary/50"
                  >
                    <option value="medication">Medication</option>
                    <option value="lab_sample">Lab Sample</option>
                    <option value="supplies">Supplies</option>
                    <option value="equipment">Equipment</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium mb-1 block">Priority</label>
                  <select
                    value={editedTask.priority}
                    onChange={(e) => setEditedTask({ ...editedTask, priority: e.target.value as ParsedTask['priority'] })}
                    className="w-full rounded-md bg-secondary border border-border text-foreground text-sm px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary/50"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium mb-1 block">Pickup</label>
                  <input
                    type="text"
                    value={editedTask.pickupLocation}
                    onChange={(e) => setEditedTask({ ...editedTask, pickupLocation: e.target.value })}
                    className="w-full rounded-md bg-secondary border border-border text-foreground text-sm px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary/50"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium mb-1 block">Delivery</label>
                  <input
                    type="text"
                    value={editedTask.deliveryLocation}
                    onChange={(e) => setEditedTask({ ...editedTask, deliveryLocation: e.target.value })}
                    className="w-full rounded-md bg-secondary border border-border text-foreground text-sm px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary/50"
                  />
                </div>
              </div>
            ) : (
              /* Display Fields */
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
                <div className="flex items-center gap-2">
                  {TYPE_ICONS[parsed.type]}
                  <div>
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Type</p>
                    <p className="text-sm font-medium text-foreground">{TYPE_LABELS[parsed.type]}</p>
                  </div>
                </div>
                <div>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">Priority</p>
                  <PriorityBadge priority={parsed.priority as TaskPriority} />
                </div>
                <div>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider">From</p>
                  <p className="text-sm font-medium text-foreground">{parsed.pickupLocation}</p>
                </div>
                <div className="flex items-center gap-2">
                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <div>
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider">To</p>
                    <p className="text-sm font-medium text-foreground">{parsed.deliveryLocation}</p>
                  </div>
                </div>
              </div>
            )}

            {/* Create Button */}
            <button
              onClick={handleCreate}
              disabled={creating}
              className={cn(
                'flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-lg text-sm font-medium transition-all',
                'bg-primary text-primary-foreground',
                'hover:bg-primary/90',
                'disabled:opacity-60 disabled:cursor-not-allowed'
              )}
            >
              {creating ? (
                <LoadingSpinner size="sm" variant="spinner" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              {creating ? 'Creating...' : 'Confirm & Create Task'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
