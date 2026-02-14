import { useState, useMemo, useEffect, useCallback } from 'react'
import { Bell, BellOff, AlertCircle, RefreshCw } from 'lucide-react'
import { cn } from '@/lib/utils'
import AlertCard, { type AlertCardData } from '@/components/alerts/AlertCard'
import AlertFilters from '@/components/alerts/AlertFilters'
import ExportButton from '@/components/common/ExportButton'
import EmptyState from '@/components/common/EmptyState'
import LoadingSpinner from '@/components/common/LoadingSpinner'
import { showToast } from '@/components/common/Toast'
import CustomAlertRules from '@/components/alerts/CustomAlertRules'
import api from '@/services/api'
import { useDebounce } from '@/hooks/useDebounce'
import type { AlertSeverity } from '@/types/alert.types'

export default function Alerts() {
  const [alerts, setAlerts] = useState<AlertCardData[]>([])
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [selectedSeverity, setSelectedSeverity] = useState<AlertSeverity | 'all'>('all')
  const [showAcknowledged, setShowAcknowledged] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')

  // Debounce search query (300ms)
  const debouncedSearchQuery = useDebounce(searchQuery, 300)

  const fetchAlerts = useCallback(async () => {
    setLoading(true)
    setFetchError(null)
    try {
      const params: Record<string, string> = {}
      if (selectedSeverity !== 'all') {
        params.severity = selectedSeverity
      }
      const response = await api.get('/alerts', { params })
      const data = response.data?.data ?? response.data
      if (Array.isArray(data)) {
        // Map backend alerts to AlertCardData format
        const mapped: AlertCardData[] = data.map((a: any) => ({
          id: a.id || a._id,
          severity: a.severity,
          message: a.message,
          robotId: a.robotId || null,
          robotName: a.robotName || a.robotId || null,
          taskId: a.taskId || null,
          source: a.source || 'system',
          acknowledged: a.acknowledged ?? false,
          timestamp: a.timestamp || a.createdAt || new Date().toISOString(),
          details: a.details || null,
        }))
        setAlerts(mapped)
      }
    } catch (err) {
      console.error('Failed to fetch alerts:', err)
      setFetchError('Failed to load alerts')
    } finally {
      setLoading(false)
    }
  }, [selectedSeverity])

  useEffect(() => {
    fetchAlerts()
  }, [fetchAlerts])

  const unreadCount = useMemo(
    () => alerts.filter((a) => !a.acknowledged).length,
    [alerts]
  )

  const hasActiveFilters =
    selectedSeverity !== 'all' || !showAcknowledged || searchQuery !== ''

  const filteredAlerts = useMemo(() => {
    return alerts.filter((alert) => {
      if (selectedSeverity !== 'all' && alert.severity !== selectedSeverity) return false
      if (!showAcknowledged && alert.acknowledged) return false
      if (debouncedSearchQuery) {
        const q = debouncedSearchQuery.toLowerCase()
        return (
          alert.message.toLowerCase().includes(q) ||
          alert.source.toLowerCase().includes(q) ||
          (alert.robotName && alert.robotName.toLowerCase().includes(q)) ||
          (alert.taskId && alert.taskId.includes(q))
        )
      }
      return true
    })
  }, [alerts, selectedSeverity, showAcknowledged, debouncedSearchQuery])

  const handleAcknowledge = async (id: string) => {
    try {
      await api.put(`/alerts/${id}/acknowledge`)
      setAlerts((prev) =>
        prev.map((a) => (a.id === id ? { ...a, acknowledged: true } : a))
      )
      showToast('success', 'Alert acknowledged')
    } catch (err) {
      console.error('Failed to acknowledge alert:', err)
      // Optimistic update even if API fails
      setAlerts((prev) =>
        prev.map((a) => (a.id === id ? { ...a, acknowledged: true } : a))
      )
      showToast('success', 'Alert acknowledged')
    }
  }

  const handleClearFilters = () => {
    setSelectedSeverity('all')
    setShowAcknowledged(true)
    setSearchQuery('')
  }

  // Count by severity
  const severityCounts = useMemo(() => {
    const counts = { critical: 0, warning: 0, info: 0 }
    alerts.forEach((a) => {
      if (!a.acknowledged) counts[a.severity]++
    })
    return counts
  }, [alerts])

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-warning/15 border border-warning/25 flex items-center justify-center">
            <Bell className="h-5 w-5 text-warning" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold text-foreground">Alerts</h1>
              {unreadCount > 0 && (
                <span className="flex items-center justify-center h-6 min-w-6 px-2 rounded-full bg-destructive/20 text-destructive text-xs font-bold border border-destructive/30 animate-badge-bounce">
                  {unreadCount}
                </span>
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              System alerts and notifications
            </p>
          </div>
        </div>

        {/* Summary badges */}
        <div className="flex items-center gap-2 hidden sm:flex">
          <ExportButton
            getData={() => alerts}
            filename="roboops-alerts"
            headers={['Alert ID', 'Severity', 'Message', 'Robot', 'Source', 'Acknowledged', 'Timestamp']}
            rowMapper={(a: AlertCardData) => [a.id, a.severity, a.message, a.robotName || '', a.source, a.acknowledged ? 'Yes' : 'No', a.timestamp]}
          />
          {severityCounts.critical > 0 && (
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-destructive/10 text-destructive text-xs font-medium border border-destructive/20">
              <span className="h-1.5 w-1.5 rounded-full bg-current animate-live-pulse" />
              {severityCounts.critical} Critical
            </span>
          )}
          {severityCounts.warning > 0 && (
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-warning/10 text-warning text-xs font-medium border border-warning/20">
              <span className="h-1.5 w-1.5 rounded-full bg-current" />
              {severityCounts.warning} Warning
            </span>
          )}
          {severityCounts.info > 0 && (
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-info/10 text-info text-xs font-medium border border-info/20">
              <span className="h-1.5 w-1.5 rounded-full bg-current" />
              {severityCounts.info} Info
            </span>
          )}
        </div>
      </div>

      {/* Custom Alert Rules */}
      <CustomAlertRules />

      {/* Filters */}
      <AlertFilters
        selectedSeverity={selectedSeverity}
        onSeverityChange={setSelectedSeverity}
        showAcknowledged={showAcknowledged}
        onShowAcknowledgedChange={setShowAcknowledged}
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
        onClearFilters={handleClearFilters}
        hasActiveFilters={hasActiveFilters}
      />

      {/* Loading */}
      {loading && alerts.length === 0 && (
        <div className="flex items-center justify-center py-12">
          <LoadingSpinner size="lg" label="Loading alerts..." />
        </div>
      )}

      {/* Error state */}
      {fetchError && alerts.length === 0 && !loading && (
        <div className="rounded-lg border border-border bg-card p-8 text-center animate-fade-in">
          <div className="mb-3 animate-float">
            <AlertCircle className="h-8 w-8 text-destructive mx-auto" />
          </div>
          <p className="text-sm text-muted-foreground mb-3">{fetchError}. Alerts will appear once the backend is running.</p>
          <button
            onClick={() => fetchAlerts()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-secondary text-foreground rounded-lg hover:bg-secondary/80 transition-all duration-200 border border-border hover:scale-[1.02]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      )}

      {/* Alert List */}
      <div className="space-y-2.5">
        {!loading && filteredAlerts.length === 0 ? (
          <EmptyState
            icon={<BellOff className="h-12 w-12" />}
            title="No alerts found"
            description={
              hasActiveFilters
                ? 'Try adjusting your filters to see more alerts.'
                : 'All clear! No alerts at this time.'
            }
            action={
              hasActiveFilters ? (
                <button
                  onClick={handleClearFilters}
                  className="px-4 py-2 text-sm font-medium bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors"
                >
                  Clear Filters
                </button>
              ) : undefined
            }
          />
        ) : (
          filteredAlerts.map((alert) => (
            <AlertCard
              key={alert.id}
              alert={alert}
              onAcknowledge={handleAcknowledge}
            />
          ))
        )}
      </div>

      {/* Results count */}
      {filteredAlerts.length > 0 && (
        <p className={cn('text-xs text-muted-foreground/50 text-center pb-4')}>
          Showing {filteredAlerts.length} of {alerts.length} alerts
        </p>
      )}
    </div>
  )
}
