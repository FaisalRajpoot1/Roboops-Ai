import { useState, useEffect, useCallback } from 'react'
import {
  FileWarning,
  ChevronDown,
  ChevronUp,
  Printer,
  Copy,
  Plus,
  RefreshCw,
  AlertTriangle,
  Shield,
  Zap,
  Bot,
  Clock,
  CheckCircle,
  Eye,
  XCircle,
  Filter,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { showToast } from '@/components/common/Toast'
import api from '@/services/api'

// ── Types ────────────────────────────────────────────────────────────────

interface IncidentReport {
  id: string
  type: 'collision' | 'task_failure' | 'sla_breach' | 'geofence_violation' | 'robot_error' | 'battery_critical'
  severity: 'low' | 'medium' | 'high' | 'critical'
  title: string
  summary: string
  timeline: Array<{ time: string; event: string }>
  rootCause: string
  affectedRobots: string[]
  affectedTasks: string[]
  correctiveActions: string[]
  generatedAt: string
  status: 'open' | 'reviewing' | 'closed'
}

// ── Helpers ──────────────────────────────────────────────────────────────

const severityConfig: Record<string, { color: string; bg: string; border: string }> = {
  low: { color: 'text-blue-400', bg: 'bg-blue-500/15', border: 'border-blue-500/30' },
  medium: { color: 'text-yellow-400', bg: 'bg-yellow-500/15', border: 'border-yellow-500/30' },
  high: { color: 'text-orange-400', bg: 'bg-orange-500/15', border: 'border-orange-500/30' },
  critical: { color: 'text-red-400', bg: 'bg-red-500/15', border: 'border-red-500/30' },
}

const statusConfig: Record<string, { color: string; bg: string; icon: typeof CheckCircle }> = {
  open: { color: 'text-red-400', bg: 'bg-red-500/15', icon: AlertTriangle },
  reviewing: { color: 'text-yellow-400', bg: 'bg-yellow-500/15', icon: Eye },
  closed: { color: 'text-green-400', bg: 'bg-green-500/15', icon: CheckCircle },
}

const typeIcons: Record<string, typeof Shield> = {
  collision: AlertTriangle,
  task_failure: XCircle,
  sla_breach: Clock,
  geofence_violation: Shield,
  robot_error: Bot,
  battery_critical: Zap,
}

function SeverityBadge({ severity }: { severity: string }) {
  const cfg = severityConfig[severity] || severityConfig.medium
  return (
    <span className={cn('inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border', cfg.bg, cfg.color, cfg.border)}>
      {severity.charAt(0).toUpperCase() + severity.slice(1)}
    </span>
  )
}

function StatusBadge({ status }: { status: string }) {
  const cfg = statusConfig[status] || statusConfig.open
  const Icon = cfg.icon
  return (
    <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium', cfg.bg, cfg.color)}>
      <Icon className="h-3 w-3" />
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  )
}

// ── Report Card ──────────────────────────────────────────────────────────

function ReportCard({ report }: { report: IncidentReport }) {
  const [expanded, setExpanded] = useState(false)
  const TypeIcon = typeIcons[report.type] || FileWarning

  const handlePrint = () => {
    window.print()
  }

  const handleCopy = () => {
    const text = [
      `INCIDENT REPORT: ${report.title}`,
      `ID: ${report.id}`,
      `Type: ${report.type} | Severity: ${report.severity} | Status: ${report.status}`,
      `Generated: ${new Date(report.generatedAt).toLocaleString()}`,
      '',
      `SUMMARY:`,
      report.summary,
      '',
      `ROOT CAUSE:`,
      report.rootCause,
      '',
      `TIMELINE:`,
      ...report.timeline.map((t) => `  - ${new Date(t.time).toLocaleTimeString()}: ${t.event}`),
      '',
      `AFFECTED ROBOTS: ${report.affectedRobots.join(', ') || 'None'}`,
      `AFFECTED TASKS: ${report.affectedTasks.join(', ') || 'None'}`,
      '',
      `CORRECTIVE ACTIONS:`,
      ...report.correctiveActions.map((a, i) => `  ${i + 1}. ${a}`),
    ].join('\n')

    navigator.clipboard.writeText(text).then(() => {
      showToast('success', 'Report copied to clipboard')
    }).catch(() => {
      showToast('error', 'Failed to copy')
    })
  }

  return (
    <div className={cn(
      'border rounded-lg transition-all',
      severityConfig[report.severity]?.border || 'border-border',
      expanded ? 'bg-card' : 'bg-card/50'
    )}>
      {/* Header */}
      <div
        className="flex items-center justify-between p-4 cursor-pointer hover:bg-secondary/30 transition-colors rounded-lg"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="flex items-center gap-3 min-w-0">
          <TypeIcon className={cn('h-4.5 w-4.5 flex-shrink-0', severityConfig[report.severity]?.color || 'text-muted-foreground')} />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-medium text-foreground">{report.title}</span>
              <SeverityBadge severity={report.severity} />
              <StatusBadge status={report.status} />
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              {new Date(report.generatedAt).toLocaleString()} | {report.type.replace(/_/g, ' ')}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0 ml-2">
          {expanded ? (
            <ChevronUp className="h-4 w-4 text-muted-foreground" />
          ) : (
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          )}
        </div>
      </div>

      {/* Expanded Content */}
      {expanded && (
        <div className="px-4 pb-4 space-y-4 border-t border-border pt-4">
          {/* Summary */}
          <div>
            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Summary</h4>
            <p className="text-sm text-foreground/90 leading-relaxed">{report.summary}</p>
          </div>

          {/* Timeline */}
          {report.timeline.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Timeline</h4>
              <div className="space-y-1.5 pl-3 border-l-2 border-border">
                {report.timeline.map((entry, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <span className="text-xs text-muted-foreground font-mono flex-shrink-0 w-20">
                      {new Date(entry.time).toLocaleTimeString()}
                    </span>
                    <span className="text-xs text-foreground/80">{entry.event}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Root Cause */}
          <div>
            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Root Cause</h4>
            <p className="text-sm text-foreground/90">{report.rootCause}</p>
          </div>

          {/* Affected */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Affected Robots</h4>
              {report.affectedRobots.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {report.affectedRobots.map((r) => (
                    <span key={r} className="text-xs bg-secondary px-2 py-0.5 rounded text-foreground">{r}</span>
                  ))}
                </div>
              ) : (
                <span className="text-xs text-muted-foreground">None</span>
              )}
            </div>
            <div>
              <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Affected Tasks</h4>
              {report.affectedTasks.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {report.affectedTasks.map((t) => (
                    <span key={t} className="text-xs bg-secondary px-2 py-0.5 rounded font-mono text-foreground">{t}</span>
                  ))}
                </div>
              ) : (
                <span className="text-xs text-muted-foreground">None</span>
              )}
            </div>
          </div>

          {/* Corrective Actions */}
          <div>
            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Corrective Actions</h4>
            <ul className="space-y-1">
              {report.correctiveActions.map((action, i) => (
                <li key={i} className="flex items-start gap-2 text-xs text-foreground/80">
                  <CheckCircle className="h-3.5 w-3.5 text-green-400 flex-shrink-0 mt-0.5" />
                  {action}
                </li>
              ))}
            </ul>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 pt-2 border-t border-border">
            <button
              onClick={(e) => { e.stopPropagation(); handlePrint() }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-secondary text-foreground hover:bg-secondary/80 transition-colors"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); handleCopy() }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-secondary text-foreground hover:bg-secondary/80 transition-colors"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy as Text
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Main Component ──────────────────────────────────────────────────────

export default function IncidentReports() {
  const [reports, setReports] = useState<IncidentReport[]>([])
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [filterType, setFilterType] = useState<string>('all')
  const [filterSeverity, setFilterSeverity] = useState<string>('all')

  const fetchReports = useCallback(async () => {
    try {
      const res = await api.get('/analytics/incidents')
      const data = res.data?.data ?? res.data
      setReports(Array.isArray(data) ? data : [])
    } catch {
      // silent
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchReports()
    const interval = setInterval(fetchReports, 15000)
    return () => clearInterval(interval)
  }, [fetchReports])

  const handleGenerateReport = async () => {
    setGenerating(true)
    try {
      const res = await api.post('/analytics/incidents/generate', {
        type: 'robot_error',
        triggerId: 'bot-01',
      })
      const report = res.data?.data ?? res.data
      setReports((prev) => [report, ...prev])
      showToast('success', 'Incident report generated')
    } catch {
      showToast('error', 'Failed to generate report')
    } finally {
      setGenerating(false)
    }
  }

  const filteredReports = reports.filter((r) => {
    if (filterType !== 'all' && r.type !== filterType) return false
    if (filterSeverity !== 'all' && r.severity !== filterSeverity) return false
    return true
  })

  return (
    <div className="bg-card border border-border rounded-lg p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
          <FileWarning className="h-5 w-5 text-orange-400" />
          Incident Reports
        </h2>
        <div className="flex items-center gap-2">
          <button
            onClick={handleGenerateReport}
            disabled={generating}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-primary/10 text-primary hover:bg-primary/20 transition-colors border border-primary/20 disabled:opacity-50"
          >
            {generating ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            Generate Report
          </button>
          <button
            onClick={fetchReports}
            className="p-1.5 rounded-md hover:bg-secondary transition-colors"
            title="Refresh"
          >
            <RefreshCw className={cn('h-3.5 w-3.5 text-muted-foreground', loading && 'animate-spin')} />
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3 mb-4">
        <div className="flex items-center gap-1.5">
          <Filter className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="text-xs text-muted-foreground">Filter:</span>
        </div>
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
        >
          <option value="all">All Types</option>
          <option value="collision">Collision</option>
          <option value="task_failure">Task Failure</option>
          <option value="sla_breach">SLA Breach</option>
          <option value="geofence_violation">Geofence Violation</option>
          <option value="robot_error">Robot Error</option>
          <option value="battery_critical">Battery Critical</option>
        </select>
        <select
          value={filterSeverity}
          onChange={(e) => setFilterSeverity(e.target.value)}
          className="rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
        >
          <option value="all">All Severities</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
          <option value="critical">Critical</option>
        </select>
        <span className="text-xs text-muted-foreground ml-auto">
          {filteredReports.length} report{filteredReports.length !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Report List */}
      <div className="space-y-2 max-h-[600px] overflow-y-auto">
        {loading && reports.length === 0 && (
          <div className="flex items-center justify-center py-8">
            <RefreshCw className="h-5 w-5 animate-spin text-muted-foreground" />
            <span className="ml-2 text-sm text-muted-foreground">Loading reports...</span>
          </div>
        )}
        {!loading && filteredReports.length === 0 && (
          <div className="text-center py-8">
            <FileWarning className="h-8 w-8 text-muted-foreground mx-auto mb-2 opacity-40" />
            <p className="text-sm text-muted-foreground">No incident reports found</p>
            <p className="text-xs text-muted-foreground mt-1">Reports are automatically generated when incidents occur</p>
          </div>
        )}
        {filteredReports.map((report) => (
          <ReportCard key={report.id} report={report} />
        ))}
      </div>
    </div>
  )
}
