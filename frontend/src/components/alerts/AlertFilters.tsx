import { Search, X, Filter } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { AlertSeverity } from '@/types/alert.types'

interface AlertFiltersProps {
  selectedSeverity: AlertSeverity | 'all'
  onSeverityChange: (severity: AlertSeverity | 'all') => void
  showAcknowledged: boolean
  onShowAcknowledgedChange: (show: boolean) => void
  searchQuery: string
  onSearchQueryChange: (query: string) => void
  onClearFilters: () => void
  hasActiveFilters: boolean
}

const severityOptions: { value: AlertSeverity | 'all'; label: string; color: string }[] = [
  { value: 'all', label: 'All', color: 'bg-secondary text-foreground border-border' },
  {
    value: 'critical',
    label: 'Critical',
    color: 'bg-destructive/15 text-destructive border-destructive/30',
  },
  {
    value: 'warning',
    label: 'Warning',
    color: 'bg-warning/15 text-warning border-warning/30',
  },
  {
    value: 'info',
    label: 'Info',
    color: 'bg-info/15 text-info border-info/30',
  },
]

export default function AlertFilters({
  selectedSeverity,
  onSeverityChange,
  showAcknowledged,
  onShowAcknowledgedChange,
  searchQuery,
  onSearchQueryChange,
  onClearFilters,
  hasActiveFilters,
}: AlertFiltersProps) {
  return (
    <div className="bg-card border border-border rounded-lg px-4 py-3">
      <div className="flex items-center gap-4 flex-wrap">
        {/* Filter Icon */}
        <div className="flex items-center gap-2 text-muted-foreground">
          <Filter className="h-4 w-4" />
          <span className="text-xs font-medium uppercase tracking-wider">Filters</span>
        </div>

        {/* Severity Toggle */}
        <div className="flex items-center gap-1 bg-secondary/50 rounded-lg p-0.5">
          {severityOptions.map((option) => (
            <button
              key={option.value}
              onClick={() => onSeverityChange(option.value)}
              className={cn(
                'px-3 py-1.5 text-xs font-medium rounded-md transition-all duration-200 border',
                selectedSeverity === option.value
                  ? option.color
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              )}
            >
              {option.label}
            </button>
          ))}
        </div>

        {/* Divider */}
        <div className="h-6 w-px bg-border" />

        {/* Acknowledged Toggle */}
        <label className="flex items-center gap-2 cursor-pointer select-none">
          <div className="relative">
            <input
              type="checkbox"
              checked={showAcknowledged}
              onChange={(e) => onShowAcknowledgedChange(e.target.checked)}
              className="sr-only peer"
            />
            <div className="h-5 w-9 rounded-full bg-secondary border border-border peer-checked:bg-primary/30 peer-checked:border-primary/50 transition-colors" />
            <div className="absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-muted-foreground peer-checked:bg-primary peer-checked:translate-x-4 transition-all" />
          </div>
          <span className="text-xs text-muted-foreground">Show acknowledged</span>
        </label>

        {/* Spacer */}
        <div className="flex-1" />

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="Search alerts..."
            className="h-8 w-56 pl-8 pr-3 text-xs bg-secondary border border-border rounded-md text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary/50 focus:border-primary/50 transition-all"
          />
        </div>

        {/* Clear Filters */}
        {hasActiveFilters && (
          <button
            onClick={onClearFilters}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-secondary rounded-md transition-colors"
          >
            <X className="h-3 w-3" />
            Clear
          </button>
        )}
      </div>
    </div>
  )
}
