import { useState, useMemo, useEffect, useCallback } from 'react'
import { ScrollText, AlertCircle, RefreshCw } from 'lucide-react'
import LogViewer, { type LogEntry, type LogLevel } from '@/components/logs/LogViewer'
import LogFilters from '@/components/logs/LogFilters'
import ExportButton from '@/components/common/ExportButton'
import LoadingSpinner from '@/components/common/LoadingSpinner'
import api from '@/services/api'
import { useDebounce } from '@/hooks/useDebounce'

export default function Logs() {
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)

  const [enabledLevels, setEnabledLevels] = useState<Set<LogLevel>>(
    new Set(['ERROR', 'WARN', 'INFO', 'DEBUG'])
  )
  const [robotFilter, setRobotFilter] = useState('')
  const [taskIdSearch, setTaskIdSearch] = useState('')
  const [keywordSearch, setKeywordSearch] = useState('')

  // Debounce text-based search inputs
  const debouncedTaskIdSearch = useDebounce(taskIdSearch, 300)
  const debouncedKeywordSearch = useDebounce(keywordSearch, 300)

  const fetchLogs = useCallback(async () => {
    setLoading(true)
    setFetchError(null)
    try {
      const params: Record<string, string | number> = { limit: 200 }
      const response = await api.get('/logs', { params })
      const data = response.data?.data ?? response.data
      if (Array.isArray(data)) {
        // Map backend logs to LogEntry format
        const mapped: LogEntry[] = data.map((l: any, idx: number) => ({
          id: l.id || l._id || `log-${idx}`,
          timestamp: l.timestamp || l.createdAt || new Date().toISOString(),
          level: mapLogLevel(l.level),
          source: l.source || 'system',
          robotId: l.robotId || null,
          taskId: l.taskId || null,
          message: l.message || '',
        }))
        setLogs(mapped)
      }
    } catch (err) {
      console.error('Failed to fetch logs:', err)
      setFetchError('Failed to load logs')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchLogs()
  }, [fetchLogs])

  function mapLogLevel(level: string): LogLevel {
    const upper = (level || '').toUpperCase()
    if (upper === 'ERROR' || upper === 'FATAL') return 'ERROR'
    if (upper === 'WARN' || upper === 'WARNING') return 'WARN'
    if (upper === 'INFO') return 'INFO'
    if (upper === 'DEBUG' || upper === 'TRACE') return 'DEBUG'
    return 'INFO'
  }

  const handleToggleLevel = (level: LogLevel) => {
    setEnabledLevels((prev) => {
      const next = new Set(prev)
      if (next.has(level)) {
        // Don't allow deselecting all
        if (next.size > 1) next.delete(level)
      } else {
        next.add(level)
      }
      return next
    })
  }

  const hasActiveFilters =
    enabledLevels.size < 4 || robotFilter !== '' || taskIdSearch !== '' || keywordSearch !== ''

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      if (!enabledLevels.has(log.level)) return false
      if (robotFilter && log.robotId !== robotFilter) return false
      if (debouncedTaskIdSearch && (!log.taskId || !log.taskId.includes(debouncedTaskIdSearch))) return false
      if (debouncedKeywordSearch) {
        const q = debouncedKeywordSearch.toLowerCase()
        return (
          log.message.toLowerCase().includes(q) ||
          log.source.toLowerCase().includes(q) ||
          (log.robotId && log.robotId.toLowerCase().includes(q))
        )
      }
      return true
    })
  }, [logs, enabledLevels, robotFilter, debouncedTaskIdSearch, debouncedKeywordSearch])

  const handleClearFilters = () => {
    setEnabledLevels(new Set(['ERROR', 'WARN', 'INFO', 'DEBUG']))
    setRobotFilter('')
    setTaskIdSearch('')
    setKeywordSearch('')
  }

  return (
    <div className="h-[calc(100vh-8rem)] flex flex-col gap-4 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-secondary border border-border flex items-center justify-center">
            <ScrollText className="h-5 w-5 text-muted-foreground" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">System Logs</h1>
            <p className="text-sm text-muted-foreground">
              Real-time activity logs and audit trail
            </p>
          </div>
        </div>
        <ExportButton
          getData={() => filteredLogs}
          filename="roboops-logs"
          headers={['Log ID', 'Timestamp', 'Level', 'Source', 'Robot ID', 'Task ID', 'Message']}
          rowMapper={(l: LogEntry) => [l.id, l.timestamp, l.level, l.source, l.robotId || '', l.taskId || '', l.message]}
        />
      </div>

      {/* Filters */}
      <LogFilters
        enabledLevels={enabledLevels}
        onToggleLevel={handleToggleLevel}
        robotFilter={robotFilter}
        onRobotFilterChange={setRobotFilter}
        taskIdSearch={taskIdSearch}
        onTaskIdSearchChange={setTaskIdSearch}
        keywordSearch={keywordSearch}
        onKeywordSearchChange={setKeywordSearch}
        onClearFilters={handleClearFilters}
        hasActiveFilters={hasActiveFilters}
        totalCount={logs.length}
        filteredCount={filteredLogs.length}
        filteredLogs={filteredLogs}
      />

      {/* Loading */}
      {loading && logs.length === 0 && (
        <div className="flex items-center justify-center flex-1">
          <LoadingSpinner size="lg" label="Loading logs..." />
        </div>
      )}

      {/* Error state */}
      {fetchError && logs.length === 0 && !loading && (
        <div className="rounded-lg border border-border bg-card p-8 text-center flex-1 flex items-center justify-center animate-fade-in">
          <div className="flex flex-col items-center gap-3">
            <div className="animate-float">
              <AlertCircle className="h-8 w-8 text-destructive" />
            </div>
            <p className="text-sm text-muted-foreground">{fetchError}. Logs will appear once the backend is running.</p>
            <button
              onClick={() => fetchLogs()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-secondary text-foreground rounded-lg hover:bg-secondary/80 transition-all duration-200 border border-border hover:scale-[1.02]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        </div>
      )}

      {/* Log Viewer */}
      {!loading && logs.length === 0 && !fetchError ? (
        <div className="rounded-lg border border-border bg-card p-8 text-center flex-1 flex items-center justify-center">
          <p className="text-sm text-muted-foreground">No logs available yet.</p>
        </div>
      ) : (
        <LogViewer logs={filteredLogs} maxLines={200} />
      )}
    </div>
  )
}
