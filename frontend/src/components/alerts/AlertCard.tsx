import { useState } from 'react'
import {
  AlertOctagon,
  AlertTriangle,
  Info,
  CheckCircle,
  ChevronDown,
  ChevronUp,
  Bot,
  ListTodo,
  Server,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatTimeAgo } from '@/utils/formatting'
import type { AlertSeverity } from '@/types/alert.types'
import type { LucideIcon } from 'lucide-react'

export interface AlertCardData {
  id: string
  severity: AlertSeverity
  message: string
  robotId: string | null
  robotName: string | null
  taskId: string | null
  source: string
  acknowledged: boolean
  timestamp: string
  details: string | null
}

const severityConfig: Record<
  AlertSeverity,
  {
    icon: LucideIcon
    stripe: string
    badge: string
    label: string
  }
> = {
  critical: {
    icon: AlertOctagon,
    stripe: 'border-l-destructive',
    badge: 'bg-destructive/15 text-destructive border-destructive/30',
    label: 'Critical',
  },
  warning: {
    icon: AlertTriangle,
    stripe: 'border-l-warning',
    badge: 'bg-warning/15 text-warning border-warning/30',
    label: 'Warning',
  },
  info: {
    icon: Info,
    stripe: 'border-l-info',
    badge: 'bg-info/15 text-info border-info/30',
    label: 'Info',
  },
}

function getSourceInfo(alert: AlertCardData) {
  if (alert.robotName || alert.robotId) {
    return {
      icon: Bot,
      label: alert.robotName || `Robot ${alert.robotId}`,
    }
  }
  if (alert.taskId) {
    return {
      icon: ListTodo,
      label: `Task #${alert.taskId}`,
    }
  }
  return {
    icon: Server,
    label: alert.source || 'System',
  }
}

interface AlertCardProps {
  alert: AlertCardData
  onAcknowledge: (id: string) => void
}

export default function AlertCard({ alert, onAcknowledge }: AlertCardProps) {
  const [expanded, setExpanded] = useState(false)
  const config = severityConfig[alert.severity]
  const Icon = config.icon
  const source = getSourceInfo(alert)
  const SourceIcon = source.icon

  return (
    <div
      className={cn(
        'border border-border/60 border-l-[3px] rounded-lg transition-all duration-200',
        config.stripe,
        alert.acknowledged
          ? 'bg-card/50 opacity-60'
          : 'bg-card hover:bg-card/80 shadow-sm'
      )}
    >
      <div className="px-4 py-3.5">
        {/* Top Row */}
        <div className="flex items-start gap-3">
          {/* Severity Icon */}
          <div
            className={cn(
              'h-9 w-9 rounded-lg border flex items-center justify-center shrink-0',
              config.badge
            )}
          >
            <Icon className="h-4.5 w-4.5" />
          </div>

          {/* Content */}
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <p
                  className={cn(
                    'text-sm font-medium leading-snug',
                    alert.acknowledged
                      ? 'text-muted-foreground'
                      : 'text-foreground'
                  )}
                >
                  {alert.message}
                </p>

                {/* Meta Row */}
                <div className="flex items-center gap-3 mt-1.5 flex-wrap">
                  {/* Severity Badge */}
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider border',
                      config.badge
                    )}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-current" />
                    {config.label}
                  </span>

                  {/* Source */}
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <SourceIcon className="h-3 w-3" />
                    {source.label}
                  </span>

                  {/* Timestamp */}
                  <span className="text-xs text-muted-foreground/60">
                    {formatTimeAgo(alert.timestamp)}
                  </span>

                  {/* Acknowledged Badge */}
                  {alert.acknowledged && (
                    <span className="inline-flex items-center gap-1 text-[10px] text-success/70">
                      <CheckCircle className="h-3 w-3" />
                      Acknowledged
                    </span>
                  )}
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-1.5 shrink-0">
                {!alert.acknowledged && (
                  <button
                    onClick={() => onAcknowledge(alert.id)}
                    className="px-3 py-1.5 text-xs font-medium bg-primary/10 text-primary hover:bg-primary/20 rounded-md transition-colors"
                  >
                    Acknowledge
                  </button>
                )}
                {alert.details && (
                  <button
                    onClick={() => setExpanded(!expanded)}
                    className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-secondary rounded-md transition-colors"
                  >
                    {expanded ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Expandable Details */}
        {expanded && alert.details && (
          <div className="mt-3 ml-12 pl-3 border-l-2 border-border/50">
            <p className="text-xs text-muted-foreground leading-relaxed whitespace-pre-line">
              {alert.details}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
