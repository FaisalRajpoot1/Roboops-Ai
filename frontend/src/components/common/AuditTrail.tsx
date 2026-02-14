import { useState, useEffect, useCallback } from 'react'
import {
  FileText,
  Search,
  RefreshCw,
  Copy,
  ChevronLeft,
  ChevronRight,
  Filter,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { showToast } from '@/components/common/Toast'
import api from '@/services/api'

// ── Types ────────────────────────────────────────────────────────────────

interface AuditEntry {
  id: string
  timestamp: string
  userId: string
  userName: string
  userRole: string
  action: string
  category: string
  details: string
  resourceType: string
  resourceId: string
  ipAddress: string
}

type AuditCategory = 'all' | 'auth' | 'task' | 'robot' | 'emergency' | 'system' | 'settings'

const CATEGORIES: { key: AuditCategory; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'auth', label: 'Auth' },
  { key: 'task', label: 'Tasks' },
  { key: 'robot', label: 'Robots' },
  { key: 'emergency', label: 'Emergency' },
  { key: 'system', label: 'System' },
  { key: 'settings', label: 'Settings' },
]

const CATEGORY_COLORS: Record<string, string> = {
  auth: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
  task: 'bg-green-500/20 text-green-400 border-green-500/30',
  robot: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30',
  emergency: 'bg-red-500/20 text-red-400 border-red-500/30',
  system: 'bg-gray-500/20 text-gray-400 border-gray-500/30',
  settings: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
}

const PAGE_SIZE = 20

// ── Component ────────────────────────────────────────────────────────────

export default function AuditTrail() {
  const [entries, setEntries] = useState<AuditEntry[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [category, setCategory] = useState<AuditCategory>('all')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  const fetchAuditLog = useCallback(async () => {
    try {
      const params: Record<string, string | number> = {
        limit: PAGE_SIZE,
        offset: (page - 1) * PAGE_SIZE,
      }
      if (category !== 'all') params.category = category

      const res = await api.get('/audit', { params })
      if (res.data?.success && res.data?.data) {
        let fetched: AuditEntry[] = res.data.data.entries || []
        const fetchedTotal: number = res.data.data.total || 0

        // Client-side text search filter
        if (search.trim()) {
          const q = search.toLowerCase()
          fetched = fetched.filter(
            (e) =>
              e.action.toLowerCase().includes(q) ||
              e.details.toLowerCase().includes(q) ||
              e.userName.toLowerCase().includes(q)
          )
        }

        setEntries(fetched)
        setTotal(search.trim() ? fetched.length : fetchedTotal)
      }
    } catch {
      // Silent fail
    } finally {
      setLoading(false)
    }
  }, [category, page, search])

  // Fetch on filter/page change
  useEffect(() => {
    fetchAuditLog()
  }, [fetchAuditLog])

  // Auto-refresh every 30s
  useEffect(() => {
    const interval = setInterval(fetchAuditLog, 30_000)
    return () => clearInterval(interval)
  }, [fetchAuditLog])

  // Reset page on category/search change
  useEffect(() => {
    setPage(1)
  }, [category, search])

  const exportCSV = useCallback(() => {
    const header = 'Timestamp,User,Role,Action,Category,Details,Resource Type,Resource ID'
    const rows = entries.map((e) =>
      [
        e.timestamp,
        e.userName,
        e.userRole,
        e.action,
        e.category,
        `"${e.details.replace(/"/g, '""')}"`,
        e.resourceType,
        e.resourceId,
      ].join(',')
    )
    const csv = [header, ...rows].join('\n')
    navigator.clipboard.writeText(csv).then(() => {
      showToast('success', 'Audit log copied to clipboard as CSV')
    }).catch(() => {
      showToast('error', 'Failed to copy to clipboard')
    })
  }, [entries])

  const formatTime = (iso: string) => {
    const d = new Date(iso)
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  }

  const formatAction = (action: string) =>
    action.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

  return (
    <div className="bg-card border border-border rounded-lg p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
          <FileText className="h-5 w-5 text-primary" />
          Audit Trail
        </h2>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchAuditLog}
            className="flex items-center gap-1.5 text-xs text-primary hover:text-primary/80 transition-colors bg-primary/10 px-3 py-1.5 rounded-md"
          >
            <RefreshCw className="h-3 w-3" />
            Refresh
          </button>
          <button
            onClick={exportCSV}
            className="flex items-center gap-1.5 text-xs text-foreground hover:text-primary transition-colors bg-secondary px-3 py-1.5 rounded-md border border-border"
          >
            <Copy className="h-3 w-3" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 mb-4">
        <div className="flex items-center gap-1.5 flex-wrap">
          <Filter className="h-3.5 w-3.5 text-muted-foreground" />
          {CATEGORIES.map((cat) => (
            <button
              key={cat.key}
              onClick={() => setCategory(cat.key)}
              className={cn(
                'px-2.5 py-1 text-xs rounded-md border transition-colors',
                category === cat.key
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-secondary text-muted-foreground border-border hover:text-foreground'
              )}
            >
              {cat.label}
            </button>
          ))}
        </div>
        <div className="relative flex-1 w-full sm:w-auto sm:max-w-xs">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search actions or details..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-background border border-border rounded-md text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        {loading && entries.length === 0 ? (
          <div className="flex items-center justify-center py-8">
            <RefreshCw className="h-4 w-4 animate-spin text-muted-foreground" />
            <span className="ml-2 text-sm text-muted-foreground">Loading audit log...</span>
          </div>
        ) : entries.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-sm text-muted-foreground">No audit entries found</p>
          </div>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border text-left">
                <th className="py-2 pr-3 text-muted-foreground font-medium">Timestamp</th>
                <th className="py-2 pr-3 text-muted-foreground font-medium">User</th>
                <th className="py-2 pr-3 text-muted-foreground font-medium">Action</th>
                <th className="py-2 pr-3 text-muted-foreground font-medium">Category</th>
                <th className="py-2 pr-3 text-muted-foreground font-medium">Details</th>
                <th className="py-2 text-muted-foreground font-medium">Resource</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id} className="border-b border-border/50 hover:bg-secondary/30 transition-colors">
                  <td className="py-2 pr-3 font-mono text-muted-foreground whitespace-nowrap">
                    {formatTime(entry.timestamp)}
                  </td>
                  <td className="py-2 pr-3 text-foreground whitespace-nowrap">
                    {entry.userName}
                    <span className="ml-1 text-muted-foreground">({entry.userRole})</span>
                  </td>
                  <td className="py-2 pr-3 text-foreground whitespace-nowrap">
                    {formatAction(entry.action)}
                  </td>
                  <td className="py-2 pr-3">
                    <span
                      className={cn(
                        'px-2 py-0.5 rounded-full text-[10px] font-medium border',
                        CATEGORY_COLORS[entry.category] || CATEGORY_COLORS.system
                      )}
                    >
                      {entry.category}
                    </span>
                  </td>
                  <td className="py-2 pr-3 text-muted-foreground max-w-[200px] truncate" title={entry.details}>
                    {entry.details}
                  </td>
                  <td className="py-2 text-muted-foreground whitespace-nowrap font-mono">
                    {entry.resourceType && entry.resourceId
                      ? `${entry.resourceType}/${entry.resourceId.slice(0, 8)}`
                      : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4 pt-3 border-t border-border">
          <span className="text-xs text-muted-foreground">
            {total} total entries
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="p-1 rounded hover:bg-secondary disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="h-4 w-4 text-muted-foreground" />
            </button>
            <span className="text-xs text-foreground font-medium">
              {page} / {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="p-1 rounded hover:bg-secondary disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
