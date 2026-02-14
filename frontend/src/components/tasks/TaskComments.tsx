import { useState, useEffect, useCallback } from 'react'
import {
  MessageSquare,
  Send,
  Trash2,
  Clock,
  User,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import api from '@/services/api'
import { formatTimeAgo } from '@/utils/formatting'

// ── Types ─────────────────────────────────────────────────────────────────

interface TaskComment {
  id: string
  taskId: string
  author: string
  authorRole: string
  content: string
  createdAt: string
}

interface TaskCommentsProps {
  taskId: string
}

// ── Constants ─────────────────────────────────────────────────────────────

const CURRENT_USER = 'Current User'

const ROLE_COLORS: Record<string, string> = {
  Admin: 'bg-purple-500/20 text-purple-400',
  Operator: 'bg-blue-500/20 text-blue-400',
  Nurse: 'bg-green-500/20 text-green-400',
  Technician: 'bg-amber-500/20 text-amber-400',
}

// ── Component ─────────────────────────────────────────────────────────────

export default function TaskComments({ taskId }: TaskCommentsProps) {
  const [comments, setComments] = useState<TaskComment[]>([])
  const [loading, setLoading] = useState(true)
  const [content, setContent] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const fetchComments = useCallback(async () => {
    try {
      const res = await api.get(`/tasks/${taskId}/comments`)
      setComments(res.data.data ?? [])
    } catch {
      // silently fail
    } finally {
      setLoading(false)
    }
  }, [taskId])

  useEffect(() => {
    fetchComments()
  }, [fetchComments])

  const handleSubmit = async () => {
    if (!content.trim() || submitting) return
    setSubmitting(true)
    try {
      const res = await api.post(`/tasks/${taskId}/comments`, {
        author: CURRENT_USER,
        authorRole: 'Operator',
        content: content.trim(),
      })
      const newComment = res.data.data as TaskComment
      setComments((prev) => [...prev, newComment])
      setContent('')
    } catch {
      // silently fail
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (commentId: string) => {
    try {
      await api.delete(`/tasks/${taskId}/comments/${commentId}`)
      setComments((prev) => prev.filter((c) => c.id !== commentId))
    } catch {
      // silently fail
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit()
    }
  }

  return (
    <div className="space-y-2">
      {/* Header */}
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <MessageSquare className="h-3 w-3" />
        <span className="font-medium">Comments</span>
        {comments.length > 0 && (
          <span className="text-[10px] bg-secondary px-1.5 py-0.5 rounded-full font-medium">
            {comments.length}
          </span>
        )}
      </div>

      {/* Comments thread */}
      <div className="space-y-2 max-h-[200px] overflow-y-auto">
        {loading ? (
          <div className="py-3 text-center">
            <span className="text-[10px] text-muted-foreground animate-pulse">Loading...</span>
          </div>
        ) : comments.length === 0 ? (
          <div className="py-3 text-center">
            <MessageSquare className="h-5 w-5 text-muted-foreground/30 mx-auto mb-1" />
            <p className="text-[10px] text-muted-foreground">No comments yet</p>
          </div>
        ) : (
          comments.map((comment) => (
            <div
              key={comment.id}
              className="group flex gap-2 p-2 rounded-lg hover:bg-secondary/40 transition-colors"
            >
              {/* Avatar placeholder */}
              <div className="flex items-center justify-center h-6 w-6 rounded-full bg-secondary text-muted-foreground shrink-0 mt-0.5">
                <User className="h-3 w-3" />
              </div>

              <div className="flex-1 min-w-0">
                {/* Author line */}
                <div className="flex items-center gap-1.5 mb-0.5">
                  <span className="text-[11px] font-semibold text-foreground truncate">
                    {comment.author}
                  </span>
                  <span
                    className={cn(
                      'px-1 py-0.5 rounded text-[8px] font-medium',
                      ROLE_COLORS[comment.authorRole] ?? 'bg-gray-500/20 text-gray-400'
                    )}
                  >
                    {comment.authorRole}
                  </span>
                  <span className="flex items-center gap-0.5 text-[9px] text-muted-foreground ml-auto">
                    <Clock className="h-2.5 w-2.5" />
                    {formatTimeAgo(comment.createdAt)}
                  </span>
                </div>

                {/* Content */}
                <p className="text-[11px] text-foreground/80 leading-relaxed break-words">
                  {comment.content}
                </p>
              </div>

              {/* Delete (own comments only) */}
              {comment.author === CURRENT_USER && (
                <button
                  onClick={() => handleDelete(comment.id)}
                  className="p-1 rounded opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-red-400 hover:bg-red-500/10 transition-all shrink-0"
                  title="Delete comment"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          ))
        )}
      </div>

      {/* Add comment input */}
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Add a comment..."
          className="flex-1 px-2.5 py-1.5 rounded-md bg-background border border-border text-[11px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
        />
        <button
          onClick={handleSubmit}
          disabled={!content.trim() || submitting}
          className="p-1.5 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
          title="Send comment"
        >
          <Send className="h-3 w-3" />
        </button>
      </div>
    </div>
  )
}
