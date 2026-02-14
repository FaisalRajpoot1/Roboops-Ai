import { useState, useEffect, useCallback } from 'react'
import {
  Wrench,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  CheckCircle,
  AlertTriangle,
  XCircle,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import api from '@/services/api'
import { showToast } from '@/components/common/Toast'

interface MaintenanceHistoryEntry {
  date: string
  type: string
  notes: string
}

interface MaintenanceRecord {
  robotId: string
  robotName: string
  lastServiceTick: number
  serviceDueEveryTicks: number
  lastServiceDate: string
  nextServiceDate: string
  ticksSinceService: number
  ticksUntilDue: number
  status: 'ok' | 'due_soon' | 'overdue'
  history: MaintenanceHistoryEntry[]
}

const STATUS_CONFIG = {
  ok: {
    label: 'OK',
    icon: CheckCircle,
    badgeClass: 'bg-green-500/15 text-green-400',
    dotClass: 'bg-green-400',
  },
  due_soon: {
    label: 'Due Soon',
    icon: AlertTriangle,
    badgeClass: 'bg-yellow-500/15 text-yellow-400',
    dotClass: 'bg-yellow-400',
  },
  overdue: {
    label: 'Overdue',
    icon: XCircle,
    badgeClass: 'bg-red-500/15 text-red-400 animate-pulse',
    dotClass: 'bg-red-400 animate-pulse',
  },
}

export default function MaintenanceScheduler() {
  const [records, setRecords] = useState<MaintenanceRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [expandedRobot, setExpandedRobot] = useState<string | null>(null)
  const [servicingId, setServicingId] = useState<string | null>(null)

  const fetchMaintenance = useCallback(async () => {
    try {
      const res = await api.get('/robots/maintenance')
      if (res.data?.success && Array.isArray(res.data.data)) {
        setRecords(res.data.data)
      }
    } catch {
      // silent
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchMaintenance()
    const interval = setInterval(fetchMaintenance, 15_000)
    return () => clearInterval(interval)
  }, [fetchMaintenance])

  async function handleService(robotId: string) {
    setServicingId(robotId)
    try {
      await api.post(`/robots/${robotId}/maintenance`)
      showToast('success', 'Maintenance performed successfully')
      await fetchMaintenance()
    } catch {
      showToast('error', 'Failed to perform maintenance')
    } finally {
      setServicingId(null)
    }
  }

  function toggleExpand(robotId: string) {
    setExpandedRobot((prev) => (prev === robotId ? null : robotId))
  }

  return (
    <div className="bg-card border border-border rounded-lg p-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
          <Wrench className="h-5 w-5 text-primary" />
          Maintenance Schedule
        </h2>
        <button
          onClick={fetchMaintenance}
          className="flex items-center gap-1.5 text-xs text-primary hover:text-primary/80 transition-colors bg-primary/10 px-3 py-1.5 rounded-md"
        >
          <RefreshCw className="h-3 w-3" />
          Refresh
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-8">
          <RefreshCw className="h-5 w-5 animate-spin text-muted-foreground" />
          <span className="ml-2 text-sm text-muted-foreground">Loading maintenance data...</span>
        </div>
      ) : records.length === 0 ? (
        <div className="text-center py-8">
          <p className="text-sm text-muted-foreground">No maintenance records found.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {records.map((record) => {
            const config = STATUS_CONFIG[record.status]
            const StatusIcon = config.icon
            const isExpanded = expandedRobot === record.robotId
            const isServicing = servicingId === record.robotId

            return (
              <div key={record.robotId} className="border border-border rounded-lg overflow-hidden">
                {/* Main row */}
                <div className="flex items-center justify-between p-3 bg-background/50">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    {/* Status dot */}
                    <span className={cn('h-2.5 w-2.5 rounded-full shrink-0', config.dotClass)} />

                    {/* Robot name */}
                    <div className="min-w-0">
                      <span className="text-sm font-medium text-foreground">
                        {record.robotName}
                      </span>
                      <p className="text-xs text-muted-foreground">
                        Last: {new Date(record.lastServiceDate).toLocaleDateString()} | Next: {new Date(record.nextServiceDate).toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 ml-3 shrink-0">
                    {/* Status badge */}
                    <span
                      className={cn(
                        'flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-full uppercase',
                        config.badgeClass
                      )}
                    >
                      <StatusIcon className="h-3 w-3" />
                      {config.label}
                    </span>

                    {/* Ticks info */}
                    <span className="text-xs text-muted-foreground font-mono hidden sm:inline">
                      {record.ticksUntilDue > 0
                        ? `${record.ticksUntilDue} ticks left`
                        : `${Math.abs(record.ticksUntilDue)} overdue`}
                    </span>

                    {/* Service button */}
                    <button
                      onClick={() => handleService(record.robotId)}
                      disabled={isServicing}
                      className={cn(
                        'flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors border',
                        record.status === 'overdue'
                          ? 'bg-red-500/15 text-red-400 border-red-500/30 hover:bg-red-500/25'
                          : record.status === 'due_soon'
                          ? 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30 hover:bg-yellow-500/25'
                          : 'bg-primary/10 text-primary border-primary/20 hover:bg-primary/20',
                        isServicing && 'opacity-50 cursor-not-allowed'
                      )}
                    >
                      {isServicing ? (
                        <RefreshCw className="h-3 w-3 animate-spin" />
                      ) : (
                        <Wrench className="h-3 w-3" />
                      )}
                      Service Now
                    </button>

                    {/* Expand toggle */}
                    <button
                      onClick={() => toggleExpand(record.robotId)}
                      className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                      title="View history"
                    >
                      {isExpanded ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Expanded history */}
                {isExpanded && (
                  <div className="border-t border-border bg-secondary/20 p-3">
                    <p className="text-xs font-medium text-muted-foreground mb-2 uppercase tracking-wide">
                      Maintenance History
                    </p>
                    {record.history.length === 0 ? (
                      <p className="text-xs text-muted-foreground">No history records.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {record.history.slice(0, 5).map((entry, idx) => (
                          <div
                            key={idx}
                            className="flex items-start gap-2 text-xs"
                          >
                            <span className="text-muted-foreground font-mono shrink-0">
                              {new Date(entry.date).toLocaleDateString()}
                            </span>
                            <span className="font-medium text-foreground">{entry.type}</span>
                            <span className="text-muted-foreground truncate">{entry.notes}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
