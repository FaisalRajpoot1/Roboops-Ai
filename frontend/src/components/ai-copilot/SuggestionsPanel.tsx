import { useState, useEffect } from 'react'
import {
  Battery,
  ListTodo,
  Route,
  AlertTriangle,
  Thermometer,
  Clock,
  CheckCircle,
  X,
  Sparkles,
  ChevronRight,
  Loader2,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { showToast } from '@/components/common/Toast'
import api from '@/services/api'

interface Suggestion {
  id: string
  icon: React.ReactNode
  iconBg: string
  title: string
  description: string
  severity: 'high' | 'medium' | 'low'
  timestamp: string
}

// Map keywords to icons
function getSuggestionIcon(title: string, description: string): { icon: React.ReactNode; iconBg: string } {
  const text = (title + ' ' + description).toLowerCase()
  if (text.includes('battery') || text.includes('charg')) {
    return { icon: <Battery className="h-4 w-4" />, iconBg: 'bg-destructive/20 text-destructive border-destructive/30' }
  }
  if (text.includes('task') || text.includes('queue')) {
    return { icon: <ListTodo className="h-4 w-4" />, iconBg: 'bg-warning/20 text-warning border-warning/30' }
  }
  if (text.includes('route') || text.includes('corridor') || text.includes('navigation')) {
    return { icon: <Route className="h-4 w-4" />, iconBg: 'bg-info/20 text-info border-info/30' }
  }
  if (text.includes('offline') || text.includes('alert') || text.includes('error')) {
    return { icon: <AlertTriangle className="h-4 w-4" />, iconBg: 'bg-destructive/20 text-destructive border-destructive/30' }
  }
  if (text.includes('temperature') || text.includes('motor') || text.includes('overheat')) {
    return { icon: <Thermometer className="h-4 w-4" />, iconBg: 'bg-warning/20 text-warning border-warning/30' }
  }
  return { icon: <Clock className="h-4 w-4" />, iconBg: 'bg-info/20 text-info border-info/30' }
}

const severityBorder: Record<string, string> = {
  high: 'border-l-destructive',
  medium: 'border-l-warning',
  low: 'border-l-info',
}

export default function SuggestionsPanel() {
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [loading, setLoading] = useState(true)
  const [appliedIds, setAppliedIds] = useState<Set<string>>(new Set())

  useEffect(() => {
    setLoading(true)
    api.get('/ai/suggestions')
      .then((res) => {
        const data = res.data?.data ?? res.data
        if (Array.isArray(data)) {
          const mapped: Suggestion[] = data.map((s: any, idx: number) => {
            const iconData = getSuggestionIcon(s.title || '', s.description || s.message || '')
            return {
              id: s.id || `suggestion-${idx}`,
              icon: iconData.icon,
              iconBg: iconData.iconBg,
              title: s.title || s.message || 'Suggestion',
              description: s.description || s.message || '',
              severity: s.severity || s.priority || 'medium',
              timestamp: s.timestamp || 'Just now',
            }
          })
          setSuggestions(mapped)
        }
      })
      .catch(() => {
        // AI suggestions unavailable - show empty state
      })
      .finally(() => setLoading(false))
  }, [])

  const handleApply = (suggestion: Suggestion) => {
    setAppliedIds((prev) => new Set(prev).add(suggestion.id))
    showToast('success', `Applied: ${suggestion.title}`)
  }

  const handleDismiss = (id: string) => {
    setSuggestions((prev) => prev.filter((s) => s.id !== id))
    showToast('info', 'Suggestion dismissed')
  }

  const activeCount = suggestions.filter((s) => !appliedIds.has(s.id)).length

  return (
    <div className="h-full flex flex-col bg-card border border-border rounded-lg overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-border">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">AI Suggestions</h3>
          </div>
          {activeCount > 0 && (
            <span className="flex items-center justify-center h-5 min-w-5 px-1.5 rounded-full bg-primary/20 text-primary text-[10px] font-bold">
              {activeCount}
            </span>
          )}
        </div>
        <p className="text-[11px] text-muted-foreground mt-0.5">
          Proactive recommendations based on fleet telemetry
        </p>
      </div>

      {/* Suggestions List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <Loader2 className="h-6 w-6 text-primary animate-spin mb-2" />
            <p className="text-xs text-muted-foreground">Loading suggestions...</p>
          </div>
        ) : suggestions.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <CheckCircle className="h-8 w-8 text-success/40 mb-2" />
            <p className="text-xs text-muted-foreground">All caught up!</p>
            <p className="text-[10px] text-muted-foreground/60">
              No pending suggestions
            </p>
          </div>
        ) : (
          suggestions.map((suggestion) => {
            const isApplied = appliedIds.has(suggestion.id)

            return (
              <div
                key={suggestion.id}
                className={cn(
                  'relative border border-border/60 border-l-2 rounded-lg p-3 transition-all duration-300',
                  severityBorder[suggestion.severity] || 'border-l-info',
                  isApplied
                    ? 'opacity-50 bg-secondary/30'
                    : 'bg-secondary/50 hover:bg-secondary/80'
                )}
              >
                {/* Suggestion Header */}
                <div className="flex items-start gap-2.5 mb-2">
                  <div
                    className={cn(
                      'h-7 w-7 rounded-md border flex items-center justify-center shrink-0',
                      suggestion.iconBg
                    )}
                  >
                    {suggestion.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="text-xs font-semibold text-foreground leading-tight">
                      {suggestion.title}
                    </h4>
                    <span className="text-[10px] text-muted-foreground/60">
                      {suggestion.timestamp}
                    </span>
                  </div>
                </div>

                {/* Description */}
                <p className="text-[11px] text-muted-foreground leading-relaxed mb-2.5">
                  {suggestion.description}
                </p>

                {/* Actions */}
                {isApplied ? (
                  <div className="flex items-center gap-1.5 text-success">
                    <CheckCircle className="h-3 w-3" />
                    <span className="text-[11px] font-medium">Applied</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleApply(suggestion)}
                      className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-primary/15 text-primary hover:bg-primary/25 rounded-md transition-colors"
                    >
                      Apply
                      <ChevronRight className="h-3 w-3" />
                    </button>
                    <button
                      onClick={() => handleDismiss(suggestion.id)}
                      className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-secondary rounded-md transition-colors"
                    >
                      <X className="h-3 w-3" />
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
