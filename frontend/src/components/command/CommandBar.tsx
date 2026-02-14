import { useState, useEffect, useRef, useCallback } from 'react'
import { Loader2, CheckCircle2, AlertCircle, X, Sparkles, ArrowRight, Send } from 'lucide-react'
import api from '@/services/api'

interface ParsedTask {
  type: 'medication' | 'lab_sample' | 'supplies' | 'equipment'
  priority: 'low' | 'medium' | 'high' | 'urgent'
  pickupLocation: string
  deliveryLocation: string
  specialInstructions: string
  confidence: number
}

const TYPE_LABELS: Record<string, string> = {
  medication: 'Medication Delivery',
  lab_sample: 'Lab Sample Transport',
  supplies: 'Supply Delivery',
  equipment: 'Equipment Transfer',
}

const PRIORITY_COLORS: Record<string, string> = {
  low: 'bg-gray-500/20 text-gray-400',
  medium: 'bg-blue-500/20 text-blue-400',
  high: 'bg-orange-500/20 text-orange-400',
  urgent: 'bg-red-500/20 text-red-400',
}

export default function CommandBar() {
  const [isOpen, setIsOpen] = useState(false)
  const [command, setCommand] = useState('')
  const [loading, setLoading] = useState(false)
  const [parsed, setParsed] = useState<ParsedTask | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [creating, setCreating] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  // Global Ctrl+K listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault()
        setIsOpen(prev => !prev)
      }
      if (e.key === 'Escape' && isOpen) {
        handleClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen])

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 100)
    }
  }, [isOpen])

  const handleClose = useCallback(() => {
    setIsOpen(false)
    setCommand('')
    setParsed(null)
    setError(null)
    setSuccess(false)
  }, [])

  const handleParse = async () => {
    if (!command.trim()) return
    setLoading(true)
    setError(null)
    setParsed(null)

    try {
      const res = await api.post('/ai/parse-task', { command: command.trim() })
      const data = res.data?.data ?? res.data
      setParsed(data)
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to parse command')
    } finally {
      setLoading(false)
    }
  }

  const handleConfirm = async () => {
    if (!parsed) return
    setCreating(true)
    setError(null)

    try {
      await api.post('/tasks', {
        type: parsed.type,
        priority: parsed.priority,
        pickupLocation: parsed.pickupLocation,
        deliveryLocation: parsed.deliveryLocation,
        specialInstructions: parsed.specialInstructions || 'Created via Command Bar',
      })
      setSuccess(true)
      setTimeout(() => handleClose(), 1500)
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to create task')
    } finally {
      setCreating(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !parsed && !loading) {
      handleParse()
    } else if (e.key === 'Enter' && parsed && !creating) {
      handleConfirm()
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[20vh]">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={handleClose} />

      {/* Command bar */}
      <div className="relative w-full max-w-xl mx-4 bg-card border border-border rounded-xl shadow-2xl overflow-hidden animate-scale-in">
        {/* Input */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-border">
          <Sparkles className="h-5 w-5 text-primary shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={command}
            onChange={(e) => { setCommand(e.target.value); setParsed(null); setError(null); setSuccess(false) }}
            onKeyDown={handleKeyDown}
            placeholder='Try "Send urgent medication to Room 5"...'
            className="flex-1 bg-transparent text-foreground text-sm placeholder:text-muted-foreground focus:outline-none"
            disabled={loading || creating}
          />
          {loading ? (
            <Loader2 className="h-4 w-4 text-primary animate-spin shrink-0" />
          ) : (
            <div className="flex items-center gap-1.5 shrink-0">
              <kbd className="px-1.5 py-0.5 rounded bg-secondary text-muted-foreground text-[10px] font-mono border border-border">
                {parsed ? '↵ confirm' : '↵ parse'}
              </kbd>
              <button onClick={handleClose} className="p-1 rounded hover:bg-secondary text-muted-foreground">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Parsed result preview */}
        {parsed && !success && (
          <div className="p-4 space-y-3">
            {/* Confidence badge */}
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">AI Parsed Result</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                parsed.confidence >= 0.8 ? 'bg-green-500/20 text-green-400' :
                parsed.confidence >= 0.6 ? 'bg-yellow-500/20 text-yellow-400' :
                'bg-red-500/20 text-red-400'
              }`}>
                {Math.round(parsed.confidence * 100)}% confidence
              </span>
            </div>

            {/* Task details */}
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-secondary/50 rounded-lg p-2.5 border border-border">
                <span className="text-[10px] text-muted-foreground uppercase tracking-wider">Type</span>
                <p className="text-sm font-medium text-foreground mt-0.5">{TYPE_LABELS[parsed.type] || parsed.type}</p>
              </div>
              <div className="bg-secondary/50 rounded-lg p-2.5 border border-border">
                <span className="text-[10px] text-muted-foreground uppercase tracking-wider">Priority</span>
                <p className="mt-0.5">
                  <span className={`inline-flex px-2 py-0.5 rounded text-xs font-semibold capitalize ${PRIORITY_COLORS[parsed.priority]}`}>
                    {parsed.priority}
                  </span>
                </p>
              </div>
            </div>

            {/* Route */}
            <div className="bg-secondary/50 rounded-lg p-2.5 border border-border">
              <span className="text-[10px] text-muted-foreground uppercase tracking-wider">Route</span>
              <div className="flex items-center gap-2 mt-1">
                <span className="text-sm text-foreground">{parsed.pickupLocation}</span>
                <ArrowRight className="h-3.5 w-3.5 text-primary shrink-0" />
                <span className="text-sm font-medium text-foreground">{parsed.deliveryLocation}</span>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2 pt-1">
              <button
                onClick={handleConfirm}
                disabled={creating}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-50"
              >
                {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {creating ? 'Creating...' : 'Create Task'}
              </button>
              <button
                onClick={() => { setParsed(null); inputRef.current?.focus() }}
                className="px-4 py-2 bg-secondary text-foreground rounded-lg text-sm font-medium hover:bg-secondary/80 transition-colors border border-border"
              >
                Edit
              </button>
            </div>
          </div>
        )}

        {/* Success state */}
        {success && (
          <div className="p-6 flex flex-col items-center gap-2">
            <CheckCircle2 className="h-8 w-8 text-green-400" />
            <p className="text-sm font-medium text-green-400">Task created successfully!</p>
          </div>
        )}

        {/* Error state */}
        {error && (
          <div className="px-4 py-3 flex items-center gap-2 text-sm text-red-400 bg-red-500/10 border-t border-red-500/20">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        {/* Hint when empty */}
        {!parsed && !error && !success && !loading && (
          <div className="px-4 py-3 border-t border-border">
            <p className="text-xs text-muted-foreground">
              Examples: "Deliver medication to Room 103" · "Urgent lab sample from Room 5" · "Send supplies to Emergency Ward"
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
