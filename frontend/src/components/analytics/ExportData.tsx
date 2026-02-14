import { useState } from 'react'
import { Download, FileText, FileJson, ChevronDown, Loader2, FileDown, Mail } from 'lucide-react'
import { cn } from '@/lib/utils'
import { showToast } from '@/components/common/Toast'
import api from '@/services/api'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
type ReportType = 'daily' | 'weekly' | 'robot-health' | 'failure-analysis'

const REPORT_LABELS: Record<ReportType, string> = {
  daily: 'Daily Summary',
  weekly: 'Weekly Report',
  'robot-health': 'Robot Health',
  'failure-analysis': 'Failure Analysis',
}

interface IncludeOptions {
  charts: boolean
  rawData: boolean
  recommendations: boolean
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function escapeCSV(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return ''
  const str = String(value)
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

function downloadFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

function formatDuration(createdAt: string, completedAt: string | null): string {
  if (!completedAt) return ''
  const start = new Date(createdAt).getTime()
  const end = new Date(completedAt).getTime()
  const diffMs = end - start
  if (diffMs <= 0) return '0m'
  const mins = Math.floor(diffMs / 60000)
  const hours = Math.floor(mins / 60)
  if (hours > 0) return `${hours}h ${mins % 60}m`
  return `${mins}m`
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export default function ExportData() {
  const [open, setOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [startDate, setStartDate] = useState(() => {
    const d = new Date()
    d.setDate(d.getDate() - 7)
    return d.toISOString().slice(0, 10)
  })
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [reportType, setReportType] = useState<ReportType>('daily')
  const [includes, setIncludes] = useState<IncludeOptions>({
    charts: true,
    rawData: true,
    recommendations: false,
  })

  const toggleInclude = (key: keyof IncludeOptions) =>
    setIncludes((prev) => ({ ...prev, [key]: !prev[key] }))

  // Fetch task data from API with date filtering
  const fetchExportData = async () => {
    try {
      const [tasksRes, dashboardRes] = await Promise.allSettled([
        api.get('/tasks', { params: { startDate, endDate } }),
        api.get('/analytics/dashboard'),
      ])

      let tasks: any[] = []
      let dashboard: any = null

      if (tasksRes.status === 'fulfilled') {
        const data = tasksRes.value.data?.data ?? tasksRes.value.data
        if (Array.isArray(data)) {
          tasks = data
        }
      }

      if (dashboardRes.status === 'fulfilled') {
        dashboard = dashboardRes.value.data?.data ?? dashboardRes.value.data
      }

      // Filter tasks by date range on the client side as well
      const from = new Date(startDate)
      const to = new Date(endDate)
      to.setHours(23, 59, 59, 999)

      tasks = tasks.filter((t) => {
        const created = new Date(t.createdAt || t.created_at || '')
        return created >= from && created <= to
      })

      return { tasks, dashboard }
    } catch (err) {
      console.error('Failed to fetch export data:', err)
      throw err
    }
  }

  // Export as CSV
  const handleCSVExport = async () => {
    setExporting(true)
    try {
      const { tasks } = await fetchExportData()

      const headers = [
        'Task ID',
        'Type',
        'Status',
        'Priority',
        'Robot',
        'Pickup',
        'Delivery',
        'Created',
        'Completed',
        'Duration',
      ]

      const rows = tasks.map((t: any) => [
        escapeCSV(t.id || t._id),
        escapeCSV(t.type),
        escapeCSV(t.status),
        escapeCSV(t.priority),
        escapeCSV(t.assignedRobotName || t.assignedRobot || ''),
        escapeCSV(t.pickupLocation || ''),
        escapeCSV(t.deliveryLocation || ''),
        escapeCSV(t.createdAt || t.created_at || ''),
        escapeCSV(t.completedAt || t.completed_at || ''),
        escapeCSV(
          formatDuration(
            t.createdAt || t.created_at || '',
            t.completedAt || t.completed_at || null
          )
        ),
      ])

      const csvContent = [headers.join(','), ...rows.map((r: string[]) => r.join(','))].join('\n')

      const filename = `roboops-${reportType}-${startDate}-to-${endDate}.csv`
      downloadFile(csvContent, filename, 'text/csv;charset=utf-8;')

      showToast('success', `CSV exported: ${tasks.length} tasks`)
      setOpen(false)
    } catch {
      showToast('error', 'Failed to export CSV. Please check your connection.')
    } finally {
      setExporting(false)
    }
  }

  // Export as JSON
  const handleJSONExport = async () => {
    setExporting(true)
    try {
      const { tasks, dashboard } = await fetchExportData()

      const exportPayload = {
        exportedAt: new Date().toISOString(),
        dateRange: { startDate, endDate },
        reportType,
        includes,
        tasks,
        ...(dashboard ? { dashboard } : {}),
      }

      const jsonContent = JSON.stringify(exportPayload, null, 2)
      const filename = `roboops-${reportType}-${startDate}-to-${endDate}.json`
      downloadFile(jsonContent, filename, 'application/json')

      showToast('success', `JSON exported: ${tasks.length} tasks`)
      setOpen(false)
    } catch {
      showToast('error', 'Failed to export JSON. Please check your connection.')
    } finally {
      setExporting(false)
    }
  }

  // Export as PDF
  const handlePDFExport = async () => {
    setExporting(true)
    try {
      const { tasks, dashboard } = await fetchExportData()
      const doc = new jsPDF()

      // Title
      doc.setFontSize(20)
      doc.setTextColor(59, 130, 246)
      doc.text('RoboOps AI Fleet Report', 14, 22)

      // Subtitle with date range
      doc.setFontSize(10)
      doc.setTextColor(100, 116, 139)
      doc.text(`Report Type: ${REPORT_LABELS[reportType]}`, 14, 30)
      doc.text(`Date Range: ${startDate} to ${endDate}`, 14, 36)
      doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 42)

      // Divider line
      doc.setDrawColor(203, 213, 225)
      doc.line(14, 46, 196, 46)

      // KPIs section
      if (dashboard) {
        doc.setFontSize(14)
        doc.setTextColor(30, 41, 59)
        doc.text('Key Performance Indicators', 14, 55)

        autoTable(doc, {
          startY: 60,
          head: [['Metric', 'Value']],
          body: [
            ['Deliveries Today', String(dashboard.deliveriesToday ?? '-')],
            ['Avg Delivery Time', `${dashboard.avgDeliveryTime ?? '-'} min`],
            ['Success Rate', `${dashboard.successRate ?? '-'}%`],
            ['Fleet Utilization', `${dashboard.fleetUtilization ?? '-'}%`],
            ['Cost Savings', `$${dashboard.costSavings ?? '-'}`],
            ['Peak Hour', String(dashboard.peakHour ?? '-')],
          ],
          theme: 'striped',
          headStyles: { fillColor: [59, 130, 246], textColor: 255, fontStyle: 'bold' },
          alternateRowStyles: { fillColor: [241, 245, 249] },
          margin: { left: 14 },
        })
      }

      // Tasks summary table
      const currentY = (doc as any).lastAutoTable?.finalY ?? 110
      doc.setFontSize(14)
      doc.setTextColor(30, 41, 59)
      doc.text('Task Summary', 14, currentY + 12)

      const statusCounts = {
        completed: tasks.filter((t: any) => t.status === 'completed').length,
        in_progress: tasks.filter((t: any) => t.status === 'in_progress').length,
        pending: tasks.filter((t: any) => t.status === 'pending').length,
        failed: tasks.filter((t: any) => t.status === 'failed').length,
      }

      autoTable(doc, {
        startY: currentY + 17,
        head: [['Status', 'Count', 'Percentage']],
        body: [
          ['Completed', String(statusCounts.completed), `${tasks.length > 0 ? Math.round((statusCounts.completed / tasks.length) * 100) : 0}%`],
          ['In Progress', String(statusCounts.in_progress), `${tasks.length > 0 ? Math.round((statusCounts.in_progress / tasks.length) * 100) : 0}%`],
          ['Pending', String(statusCounts.pending), `${tasks.length > 0 ? Math.round((statusCounts.pending / tasks.length) * 100) : 0}%`],
          ['Failed', String(statusCounts.failed), `${tasks.length > 0 ? Math.round((statusCounts.failed / tasks.length) * 100) : 0}%`],
          ['Total', String(tasks.length), '100%'],
        ],
        theme: 'striped',
        headStyles: { fillColor: [59, 130, 246], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [241, 245, 249] },
        margin: { left: 14 },
      })

      // Task details table (if rawData is included)
      if (includes.rawData && tasks.length > 0) {
        const detailY = (doc as any).lastAutoTable?.finalY ?? 170
        doc.setFontSize(14)
        doc.setTextColor(30, 41, 59)

        // Check if we need a new page
        if (detailY > 240) {
          doc.addPage()
          doc.text('Task Details', 14, 20)
        } else {
          doc.text('Task Details', 14, detailY + 12)
        }

        autoTable(doc, {
          startY: detailY > 240 ? 25 : detailY + 17,
          head: [['Task ID', 'Type', 'Status', 'Priority', 'Robot', 'Pickup', 'Delivery']],
          body: tasks.slice(0, 50).map((t: any) => [
            (t.id || '').slice(0, 12),
            t.type || '',
            t.status || '',
            t.priority || '',
            t.assignedRobotName || t.assignedRobot || '-',
            t.pickupLocation || '',
            t.deliveryLocation || '',
          ]),
          theme: 'striped',
          headStyles: { fillColor: [59, 130, 246], textColor: 255, fontStyle: 'bold', fontSize: 7 },
          bodyStyles: { fontSize: 7 },
          alternateRowStyles: { fillColor: [241, 245, 249] },
          margin: { left: 14 },
        })
      }

      // Footer
      const pageCount = doc.getNumberOfPages()
      for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i)
        doc.setFontSize(8)
        doc.setTextColor(148, 163, 184)
        doc.text(`RoboOps AI - Page ${i} of ${pageCount}`, 14, 290)
        doc.text('Generated by RoboOps AI Fleet Management System', 196, 290, { align: 'right' })
      }

      const filename = `roboops-${reportType}-${startDate}-to-${endDate}.pdf`
      doc.save(filename)

      showToast('success', `PDF exported: ${tasks.length} tasks`)
      setOpen(false)
    } catch (err) {
      console.error('PDF export failed:', err)
      showToast('error', 'Failed to export PDF. Please try again.')
    } finally {
      setExporting(false)
    }
  }

  // Email scheduling (mock)
  const [scheduleEmail, setScheduleEmail] = useState('')
  const handleScheduleEmail = () => {
    if (!scheduleEmail.trim() || !scheduleEmail.includes('@')) {
      showToast('error', 'Please enter a valid email address.')
      return
    }
    showToast('success', `Report scheduled for ${scheduleEmail}. You will receive ${REPORT_LABELS[reportType]} reports.`)
    setScheduleEmail('')
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-secondary"
      >
        <Download className="h-4 w-4 text-primary" />
        Export Report
        <ChevronDown
          className={cn(
            'h-3.5 w-3.5 text-muted-foreground transition-transform',
            open && 'rotate-180'
          )}
        />
      </button>

      {open && (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 z-40"
            onClick={() => setOpen(false)}
          />

          {/* Dropdown panel */}
          <div className="absolute right-0 top-full z-50 mt-2 w-80 rounded-xl border border-border bg-card p-5 shadow-2xl">
            <h4 className="mb-4 text-sm font-semibold text-foreground">
              Export Report
            </h4>

            {/* Date range */}
            <div className="mb-3">
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Date Range
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="flex-1 rounded-md border border-border bg-secondary px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary [color-scheme:dark]"
                />
                <span className="text-xs text-muted-foreground">to</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="flex-1 rounded-md border border-border bg-secondary px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary [color-scheme:dark]"
                />
              </div>
            </div>

            {/* Report type */}
            <div className="mb-3">
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Report Type
              </label>
              <select
                value={reportType}
                onChange={(e) => setReportType(e.target.value as ReportType)}
                className="w-full rounded-md border border-border bg-secondary px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary"
              >
                {Object.entries(REPORT_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            {/* Include options */}
            <div className="mb-4">
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Include
              </label>
              <div className="flex flex-col gap-2">
                {(
                  [
                    ['charts', 'Charts'],
                    ['rawData', 'Raw Data'],
                    ['recommendations', 'Recommendations'],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex cursor-pointer items-center gap-2 text-xs text-foreground"
                  >
                    <input
                      type="checkbox"
                      checked={includes[key]}
                      onChange={() => toggleInclude(key)}
                      className="h-3.5 w-3.5 rounded border-border accent-primary"
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>

            {/* Export buttons */}
            <div className="flex gap-2">
              <button
                onClick={handleCSVExport}
                disabled={exporting}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
              >
                {exporting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileText className="h-3.5 w-3.5" />
                )}
                CSV
              </button>
              <button
                onClick={handleJSONExport}
                disabled={exporting}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-border bg-secondary px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
              >
                {exporting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileJson className="h-3.5 w-3.5" />
                )}
                JSON
              </button>
              <button
                onClick={handlePDFExport}
                disabled={exporting}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-border bg-secondary px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
              >
                {exporting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileDown className="h-3.5 w-3.5" />
                )}
                PDF
              </button>
            </div>

            {/* Email scheduling */}
            <div className="mt-4 border-t border-border pt-4">
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Schedule Email Report
              </label>
              <div className="flex gap-2">
                <input
                  type="email"
                  value={scheduleEmail}
                  onChange={(e) => setScheduleEmail(e.target.value)}
                  placeholder="email@example.com"
                  className="flex-1 rounded-md border border-border bg-secondary px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary placeholder:text-muted-foreground"
                />
                <button
                  onClick={handleScheduleEmail}
                  className="flex items-center gap-1 rounded-md border border-border bg-secondary px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                >
                  <Mail className="h-3 w-3" />
                  Schedule
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
