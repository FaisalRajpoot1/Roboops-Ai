import { useState } from 'react'
import {
  FileText,
  Printer,
  Copy,
  Clock,
  CheckCircle2,
  AlertTriangle,
  TrendingUp,
  Users,
  Trophy,
  AlertCircle,
  Lightbulb,
  Loader2,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import api from '@/services/api'

interface ShiftReport {
  generatedAt: string
  shiftStart: string
  shiftDuration: string
  summary: {
    totalTasks: number
    tasksCompleted: number
    tasksFailed: number
    tasksPending: number
    alertsRaised: number
    criticalAlerts: number
    warningAlerts: number
    robotsUsed: number
    successRate: number
    avgDeliveryTime: number
    fleetUtilization: number
  }
  topPerformer: { id: string; name: string; completed: number; successRate: number; battery: number; status: string } | null
  worstPerformer: { id: string; name: string; completed: number; successRate: number; battery: number; status: string } | null
  robotStatuses: Array<{ id: string; name: string; completed: number; successRate: number; battery: number; status: string }>
  criticalEvents: Array<{ id: string; message: string; severity: string; timestamp: string; robotName: string | null }>
  recommendations: string[]
}

export default function ShiftHandoff() {
  const [report, setReport] = useState<ShiftReport | null>(null)
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState(false)

  const generateReport = async () => {
    setLoading(true)
    try {
      const res = await api.get('/analytics/shift-report')
      const data = res.data?.data ?? res.data
      setReport(data)
    } catch (err) {
      console.error('Failed to generate shift report:', err)
    } finally {
      setLoading(false)
    }
  }

  const handlePrint = () => {
    window.print()
  }

  const handleCopyText = () => {
    if (!report) return

    const text = [
      `SHIFT HANDOFF REPORT`,
      `Generated: ${new Date(report.generatedAt).toLocaleString()}`,
      `Duration: ${report.shiftDuration}`,
      ``,
      `SUMMARY:`,
      `- Tasks Completed: ${report.summary.tasksCompleted}/${report.summary.totalTasks}`,
      `- Tasks Failed: ${report.summary.tasksFailed}`,
      `- Tasks Pending: ${report.summary.tasksPending}`,
      `- Success Rate: ${report.summary.successRate}%`,
      `- Avg Delivery Time: ${report.summary.avgDeliveryTime} min`,
      `- Fleet Utilization: ${report.summary.fleetUtilization}%`,
      `- Alerts Raised: ${report.summary.alertsRaised} (${report.summary.criticalAlerts} critical)`,
      `- Robots Used: ${report.summary.robotsUsed}`,
      ``,
      report.topPerformer ? `TOP PERFORMER: ${report.topPerformer.name} (${report.topPerformer.completed} tasks, ${report.topPerformer.successRate}% success)` : '',
      report.worstPerformer ? `NEEDS ATTENTION: ${report.worstPerformer.name} (${report.worstPerformer.successRate}% success)` : '',
      ``,
      `RECOMMENDATIONS:`,
      ...report.recommendations.map((r, i) => `${i + 1}. ${r}`),
      ``,
      report.criticalEvents.length > 0 ? `CRITICAL EVENTS:` : '',
      ...report.criticalEvents.map(e => `- [${new Date(e.timestamp).toLocaleTimeString()}] ${e.message}`),
    ].filter(Boolean).join('\n')

    navigator.clipboard.writeText(text).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }

  return (
    <div className="rounded-xl border border-border bg-card p-5 animate-fade-in print:border-gray-300 print:shadow-none">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
            <FileText className="h-4.5 w-4.5 text-indigo-400" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-foreground">Shift Handoff Report</h3>
            <p className="text-xs text-muted-foreground">End-of-shift summary for hospital operations</p>
          </div>
        </div>
        <div className="flex items-center gap-2 print:hidden">
          {report && (
            <>
              <button
                onClick={handleCopyText}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-secondary text-foreground border border-border hover:bg-secondary/80 transition-all duration-200"
              >
                <Copy className="h-3.5 w-3.5" />
                {copied ? 'Copied!' : 'Copy Text'}
              </button>
              <button
                onClick={handlePrint}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-secondary text-foreground border border-border hover:bg-secondary/80 transition-all duration-200"
              >
                <Printer className="h-3.5 w-3.5" />
                Print
              </button>
            </>
          )}
          <button
            onClick={generateReport}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 hover:bg-indigo-500/20 transition-all duration-200 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
            {report ? 'Regenerate' : 'Generate Report'}
          </button>
        </div>
      </div>

      {/* No Report State */}
      {!report && !loading && (
        <div className="text-center py-10 print:hidden">
          <FileText className="h-10 w-10 mx-auto mb-3 text-muted-foreground/30" />
          <p className="text-sm text-muted-foreground">Click "Generate Report" to create a shift handoff summary</p>
          <p className="text-xs text-muted-foreground/60 mt-1">Includes performance metrics, critical events, and recommendations</p>
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center py-10">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          <span className="ml-2 text-sm text-muted-foreground">Generating report...</span>
        </div>
      )}

      {/* Report Content */}
      {report && !loading && (
        <div className="space-y-4">
          {/* Report Header */}
          <div className="flex items-center justify-between p-3 rounded-lg bg-secondary/30 border border-border">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-muted-foreground" />
              <span className="text-xs text-muted-foreground">
                Generated: {new Date(report.generatedAt).toLocaleString()}
              </span>
            </div>
            <span className="text-xs font-medium text-foreground">
              Duration: {report.shiftDuration}
            </span>
          </div>

          {/* Summary Stats Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-lg border border-border bg-green-500/5">
              <div className="flex items-center gap-1.5 mb-1">
                <CheckCircle2 className="h-3.5 w-3.5 text-green-400" />
                <span className="text-[10px] font-medium text-green-400 uppercase tracking-wide">Completed</span>
              </div>
              <span className="text-xl font-bold text-foreground">{report.summary.tasksCompleted}</span>
              <span className="text-xs text-muted-foreground ml-1">/ {report.summary.totalTasks}</span>
            </div>
            <div className="p-3 rounded-lg border border-border bg-red-500/5">
              <div className="flex items-center gap-1.5 mb-1">
                <AlertTriangle className="h-3.5 w-3.5 text-red-400" />
                <span className="text-[10px] font-medium text-red-400 uppercase tracking-wide">Failed</span>
              </div>
              <span className="text-xl font-bold text-foreground">{report.summary.tasksFailed}</span>
            </div>
            <div className="p-3 rounded-lg border border-border bg-blue-500/5">
              <div className="flex items-center gap-1.5 mb-1">
                <TrendingUp className="h-3.5 w-3.5 text-blue-400" />
                <span className="text-[10px] font-medium text-blue-400 uppercase tracking-wide">Success Rate</span>
              </div>
              <span className="text-xl font-bold text-foreground">{report.summary.successRate}%</span>
            </div>
            <div className="p-3 rounded-lg border border-border bg-purple-500/5">
              <div className="flex items-center gap-1.5 mb-1">
                <Users className="h-3.5 w-3.5 text-purple-400" />
                <span className="text-[10px] font-medium text-purple-400 uppercase tracking-wide">Robots</span>
              </div>
              <span className="text-xl font-bold text-foreground">{report.summary.robotsUsed}</span>
            </div>
          </div>

          {/* Additional Metrics Row */}
          <div className="grid grid-cols-3 gap-3">
            <div className="p-2.5 rounded-lg border border-border text-center">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Avg Delivery</p>
              <p className="text-sm font-semibold text-foreground">{report.summary.avgDeliveryTime} min</p>
            </div>
            <div className="p-2.5 rounded-lg border border-border text-center">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Utilization</p>
              <p className="text-sm font-semibold text-foreground">{report.summary.fleetUtilization}%</p>
            </div>
            <div className="p-2.5 rounded-lg border border-border text-center">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Alerts</p>
              <p className="text-sm font-semibold text-foreground">
                {report.summary.alertsRaised}
                {report.summary.criticalAlerts > 0 && (
                  <span className="text-red-400 text-xs ml-1">({report.summary.criticalAlerts} crit)</span>
                )}
              </p>
            </div>
          </div>

          {/* Performance Highlights */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {report.topPerformer && (
              <div className="p-3 rounded-lg border border-green-500/20 bg-green-500/5">
                <div className="flex items-center gap-1.5 mb-2">
                  <Trophy className="h-4 w-4 text-yellow-400" />
                  <span className="text-xs font-semibold text-foreground">Top Performer</span>
                </div>
                <p className="text-sm font-bold text-foreground">{report.topPerformer.name}</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {report.topPerformer.completed} tasks completed | {report.topPerformer.successRate}% success | Battery: {report.topPerformer.battery}%
                </p>
              </div>
            )}
            {report.worstPerformer && (
              <div className="p-3 rounded-lg border border-orange-500/20 bg-orange-500/5">
                <div className="flex items-center gap-1.5 mb-2">
                  <AlertCircle className="h-4 w-4 text-orange-400" />
                  <span className="text-xs font-semibold text-foreground">Needs Attention</span>
                </div>
                <p className="text-sm font-bold text-foreground">{report.worstPerformer.name}</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {report.worstPerformer.successRate}% success rate | Battery: {report.worstPerformer.battery}% | Status: {report.worstPerformer.status}
                </p>
              </div>
            )}
          </div>

          {/* Critical Events */}
          {report.criticalEvents.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold text-foreground mb-2 flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 text-red-400" />
                Critical Events Timeline
              </h4>
              <div className="space-y-1.5">
                {report.criticalEvents.map((event) => (
                  <div
                    key={event.id}
                    className="flex items-start gap-2 p-2 rounded-md border border-red-500/15 bg-red-500/5 text-xs"
                  >
                    <span className="text-muted-foreground shrink-0 font-mono">
                      {new Date(event.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <span className="text-foreground">{event.message}</span>
                    {event.robotName && (
                      <span className="text-muted-foreground shrink-0">({event.robotName})</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recommendations */}
          <div>
            <h4 className="text-xs font-semibold text-foreground mb-2 flex items-center gap-1.5">
              <Lightbulb className="h-3.5 w-3.5 text-yellow-400" />
              Recommendations for Next Shift
            </h4>
            <div className="space-y-1.5">
              {report.recommendations.map((rec, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-2 p-2 rounded-md border border-border bg-secondary/20 text-xs"
                >
                  <span className="text-primary font-bold shrink-0">{idx + 1}.</span>
                  <span className="text-foreground">{rec}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
