import { Search, X, LayoutList, LayoutGrid } from 'lucide-react'
import { cn } from '@/lib/utils'

interface TaskFiltersProps {
  search: string
  onSearchChange: (value: string) => void
  priorityFilter: string
  onPriorityFilterChange: (value: string) => void
  robotFilter: string
  onRobotFilterChange: (value: string) => void
  dateFrom: string
  onDateFromChange: (value: string) => void
  dateTo: string
  onDateToChange: (value: string) => void
  viewMode: 'list' | 'grid'
  onViewModeChange: (mode: 'list' | 'grid') => void
  onClearFilters: () => void
}

export default function TaskFilters({
  search,
  onSearchChange,
  priorityFilter,
  onPriorityFilterChange,
  robotFilter,
  onRobotFilterChange,
  dateFrom,
  onDateFromChange,
  dateTo,
  onDateToChange,
  viewMode,
  onViewModeChange,
  onClearFilters,
}: TaskFiltersProps) {
  const inputClasses =
    'rounded-md bg-secondary border border-border text-foreground text-sm px-3 py-2 focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent transition-colors placeholder:text-muted-foreground'

  const hasActiveFilters =
    search || priorityFilter || robotFilter || dateFrom || dateTo

  return (
    <div className="rounded-lg border border-border bg-card p-4 mb-4">
      <div className="flex flex-wrap items-center gap-3">
        {/* Search */}
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search by task ID, location..."
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className={cn(inputClasses, 'w-full pl-9')}
          />
        </div>

        {/* Priority Filter */}
        <select
          value={priorityFilter}
          onChange={(e) => onPriorityFilterChange(e.target.value)}
          className={cn(inputClasses, 'min-w-[130px]')}
        >
          <option value="">All Priorities</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
          <option value="urgent">Urgent</option>
        </select>

        {/* Robot Filter */}
        <select
          value={robotFilter}
          onChange={(e) => onRobotFilterChange(e.target.value)}
          className={cn(inputClasses, 'min-w-[120px]')}
        >
          <option value="">All Robots</option>
          <option value="Bot-01">Bot-01</option>
          <option value="Bot-02">Bot-02</option>
          <option value="Bot-03">Bot-03</option>
        </select>

        {/* Date From */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground whitespace-nowrap">From</span>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => onDateFromChange(e.target.value)}
            className={cn(inputClasses, 'min-w-[140px] [color-scheme:dark]')}
          />
        </div>

        {/* Date To */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground whitespace-nowrap">To</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => onDateToChange(e.target.value)}
            className={cn(inputClasses, 'min-w-[140px] [color-scheme:dark]')}
          />
        </div>

        {/* View Toggle */}
        <div className="flex items-center rounded-md border border-border bg-secondary">
          <button
            onClick={() => onViewModeChange('list')}
            className={cn(
              'flex items-center justify-center h-9 w-9 rounded-l-md transition-colors',
              viewMode === 'list'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground'
            )}
            title="List view"
          >
            <LayoutList className="h-4 w-4" />
          </button>
          <button
            onClick={() => onViewModeChange('grid')}
            className={cn(
              'flex items-center justify-center h-9 w-9 rounded-r-md transition-colors',
              viewMode === 'grid'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground'
            )}
            title="Grid view"
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
        </div>

        {/* Clear Filters */}
        {hasActiveFilters && (
          <button
            onClick={onClearFilters}
            className="flex items-center gap-1.5 rounded-md border border-border bg-secondary px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-secondary/80 transition-colors"
          >
            <X className="h-3.5 w-3.5" />
            Clear
          </button>
        )}
      </div>
    </div>
  )
}
