import { useState, useEffect, useCallback } from 'react'
import {
  StickyNote,
  Pin,
  Trash2,
  Plus,
  X,
  AlertCircle,
  Bot,
  ListChecks,
  Clock,
  Wrench,
  RefreshCw,
  Users,
  Tag,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import api from '@/services/api'
import { formatTimeAgo } from '@/utils/formatting'

// ── Types ─────────────────────────────────────────────────────────────────

type NoteCategory = 'general' | 'robot' | 'task' | 'shift' | 'maintenance' | 'urgent'

interface OperatorNote {
  id: string
  author: string
  authorRole: string
  content: string
  category: NoteCategory
  robotId?: string
  taskId?: string
  pinned: boolean
  createdAt: string
  updatedAt: string
}

// ── Constants ─────────────────────────────────────────────────────────────

const CATEGORIES: { key: NoteCategory | 'all'; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'general', label: 'General' },
  { key: 'robot', label: 'Robot' },
  { key: 'task', label: 'Task' },
  { key: 'shift', label: 'Shift' },
  { key: 'maintenance', label: 'Maintenance' },
  { key: 'urgent', label: 'Urgent' },
]

const CATEGORY_COLORS: Record<NoteCategory, string> = {
  general: 'bg-gray-500/20 text-gray-400 border-gray-500/30',
  robot: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30',
  task: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
  shift: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
  maintenance: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
  urgent: 'bg-red-500/20 text-red-400 border-red-500/30',
}

const CATEGORY_ICONS: Record<NoteCategory, React.ReactNode> = {
  general: <Tag className="h-3 w-3" />,
  robot: <Bot className="h-3 w-3" />,
  task: <ListChecks className="h-3 w-3" />,
  shift: <Users className="h-3 w-3" />,
  maintenance: <Wrench className="h-3 w-3" />,
  urgent: <AlertCircle className="h-3 w-3" />,
}

const ROLE_BADGE_COLORS: Record<string, string> = {
  Admin: 'bg-purple-500/20 text-purple-400',
  Operator: 'bg-blue-500/20 text-blue-400',
  Nurse: 'bg-green-500/20 text-green-400',
  Technician: 'bg-amber-500/20 text-amber-400',
}

const AUTO_REFRESH_MS = 15_000

// ── Component ─────────────────────────────────────────────────────────────

export default function OperatorNotes() {
  const [notes, setNotes] = useState<OperatorNote[]>([])
  const [loading, setLoading] = useState(true)
  const [activeCategory, setActiveCategory] = useState<NoteCategory | 'all'>('all')
  const [showForm, setShowForm] = useState(false)

  // Form state
  const [formContent, setFormContent] = useState('')
  const [formCategory, setFormCategory] = useState<NoteCategory>('general')
  const [formRobotId, setFormRobotId] = useState('')
  const [formTaskId, setFormTaskId] = useState('')
  const [formPinned, setFormPinned] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const fetchNotes = useCallback(async () => {
    try {
      const params: Record<string, string> = {}
      if (activeCategory !== 'all') params.category = activeCategory
      const res = await api.get('/notes', { params })
      setNotes(res.data.data ?? [])
    } catch {
      // silently fail
    } finally {
      setLoading(false)
    }
  }, [activeCategory])

  useEffect(() => {
    fetchNotes()
  }, [fetchNotes])

  // Auto-refresh
  useEffect(() => {
    const interval = setInterval(fetchNotes, AUTO_REFRESH_MS)
    return () => clearInterval(interval)
  }, [fetchNotes])

  const handleSubmit = async () => {
    if (!formContent.trim()) return
    setSubmitting(true)
    try {
      await api.post('/notes', {
        author: 'Current User',
        authorRole: 'Operator',
        content: formContent.trim(),
        category: formCategory,
        robotId: formRobotId.trim() || undefined,
        taskId: formTaskId.trim() || undefined,
        pinned: formPinned,
      })
      setFormContent('')
      setFormCategory('general')
      setFormRobotId('')
      setFormTaskId('')
      setFormPinned(false)
      setShowForm(false)
      fetchNotes()
    } catch {
      // silently fail
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await api.delete(`/notes/${id}`)
      setNotes((prev) => prev.filter((n) => n.id !== id))
    } catch {
      // silently fail
    }
  }

  const handleTogglePin = async (id: string) => {
    try {
      const res = await api.patch(`/notes/${id}/pin`)
      const updated = res.data.data as OperatorNote
      setNotes((prev) =>
        prev
          .map((n) => (n.id === id ? updated : n))
          .sort((a, b) => {
            if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
            return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          })
      )
    } catch {
      // silently fail
    }
  }

  return (
    <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-border">
        <div className="flex items-center gap-2">
          <div className="flex items-center justify-center h-8 w-8 rounded-lg bg-yellow-500/15 text-yellow-400">
            <StickyNote className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-foreground">Operator Notes</h3>
            <p className="text-[10px] text-muted-foreground">
              {notes.length} note{notes.length !== 1 ? 's' : ''} -- shift handoff
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchNotes}
            className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
            title="Refresh notes"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setShowForm(!showForm)}
            className={cn(
              'flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-all',
              showForm
                ? 'bg-red-500/15 text-red-400 border border-red-500/30'
                : 'bg-primary/15 text-primary border border-primary/30 hover:bg-primary/25'
            )}
          >
            {showForm ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
            {showForm ? 'Cancel' : 'Add Note'}
          </button>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-1.5 px-4 py-2.5 border-b border-border overflow-x-auto">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.key}
            onClick={() => setActiveCategory(cat.key)}
            className={cn(
              'px-2.5 py-1 rounded-full text-[10px] font-medium whitespace-nowrap transition-all border',
              activeCategory === cat.key
                ? 'bg-primary/20 text-primary border-primary/40'
                : 'bg-secondary/50 text-muted-foreground border-transparent hover:text-foreground hover:bg-secondary'
            )}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Add Note Form */}
      {showForm && (
        <div className="p-4 border-b border-border bg-secondary/30 space-y-3 animate-slide-up">
          <textarea
            value={formContent}
            onChange={(e) => setFormContent(e.target.value)}
            placeholder="Write a note for the next shift..."
            className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none"
            rows={3}
          />
          <div className="flex flex-wrap gap-2">
            <select
              value={formCategory}
              onChange={(e) => setFormCategory(e.target.value as NoteCategory)}
              className="px-2.5 py-1.5 rounded-md bg-background border border-border text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              {CATEGORIES.filter((c) => c.key !== 'all').map((cat) => (
                <option key={cat.key} value={cat.key}>{cat.label}</option>
              ))}
            </select>
            <input
              type="text"
              value={formRobotId}
              onChange={(e) => setFormRobotId(e.target.value)}
              placeholder="Robot ID (optional)"
              className="px-2.5 py-1.5 rounded-md bg-background border border-border text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 w-32"
            />
            <input
              type="text"
              value={formTaskId}
              onChange={(e) => setFormTaskId(e.target.value)}
              placeholder="Task ID (optional)"
              className="px-2.5 py-1.5 rounded-md bg-background border border-border text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 w-32"
            />
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={formPinned}
                onChange={(e) => setFormPinned(e.target.checked)}
                className="rounded border-border"
              />
              <Pin className="h-3 w-3" />
              Pin
            </label>
          </div>
          <div className="flex justify-end">
            <button
              onClick={handleSubmit}
              disabled={!formContent.trim() || submitting}
              className="px-4 py-1.5 rounded-md text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              {submitting ? 'Posting...' : 'Post Note'}
            </button>
          </div>
        </div>
      )}

      {/* Notes List */}
      <div className="divide-y divide-border max-h-[400px] overflow-y-auto">
        {loading ? (
          <div className="py-8 text-center">
            <div className="text-xs text-muted-foreground animate-pulse">Loading notes...</div>
          </div>
        ) : notes.length === 0 ? (
          <div className="py-8 text-center">
            <StickyNote className="h-8 w-8 text-muted-foreground/30 mx-auto mb-2" />
            <p className="text-xs text-muted-foreground">No notes yet</p>
          </div>
        ) : (
          notes.map((note) => (
            <div
              key={note.id}
              className={cn(
                'p-3 transition-colors hover:bg-secondary/30',
                note.pinned && 'bg-yellow-500/5',
                note.category === 'urgent' && 'border-l-2 border-l-red-500'
              )}
            >
              <div className="flex items-start gap-2">
                {/* Urgent pulse indicator */}
                {note.category === 'urgent' && (
                  <span className="relative flex h-2 w-2 mt-1.5 shrink-0">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-red-500" />
                  </span>
                )}

                {/* Pin icon for pinned */}
                {note.pinned && note.category !== 'urgent' && (
                  <Pin className="h-3 w-3 text-yellow-400 mt-1 shrink-0 fill-yellow-400" />
                )}

                <div className="flex-1 min-w-0">
                  {/* Author + role */}
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs font-semibold text-foreground truncate">{note.author}</span>
                    <span
                      className={cn(
                        'px-1.5 py-0.5 rounded text-[9px] font-medium',
                        ROLE_BADGE_COLORS[note.authorRole] ?? 'bg-gray-500/20 text-gray-400'
                      )}
                    >
                      {note.authorRole}
                    </span>
                    <span
                      className={cn(
                        'flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-medium border',
                        CATEGORY_COLORS[note.category]
                      )}
                    >
                      {CATEGORY_ICONS[note.category]}
                      {note.category}
                    </span>
                  </div>

                  {/* Content */}
                  <p className="text-xs text-foreground/80 leading-relaxed mb-1.5">
                    {note.content}
                  </p>

                  {/* References + timestamp */}
                  <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
                    {note.robotId && (
                      <span className="flex items-center gap-1">
                        <Bot className="h-2.5 w-2.5" />
                        {note.robotId}
                      </span>
                    )}
                    {note.taskId && (
                      <span className="flex items-center gap-1">
                        <ListChecks className="h-2.5 w-2.5" />
                        {note.taskId}
                      </span>
                    )}
                    <span className="flex items-center gap-1">
                      <Clock className="h-2.5 w-2.5" />
                      {formatTimeAgo(note.createdAt)}
                    </span>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => handleTogglePin(note.id)}
                    className={cn(
                      'p-1 rounded transition-colors',
                      note.pinned
                        ? 'text-yellow-400 hover:text-yellow-300 hover:bg-yellow-500/10'
                        : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
                    )}
                    title={note.pinned ? 'Unpin' : 'Pin'}
                  >
                    <Pin className={cn('h-3 w-3', note.pinned && 'fill-current')} />
                  </button>
                  <button
                    onClick={() => handleDelete(note.id)}
                    className="p-1 rounded text-muted-foreground hover:text-red-400 hover:bg-red-500/10 transition-colors"
                    title="Delete note"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
