import { useState, useMemo } from 'react'
import { ClipboardList, AlertCircle, RefreshCw, Play, Kanban } from 'lucide-react'
import TaskCreator from '@/components/tasks/TaskCreator'
import TaskList from '@/components/tasks/TaskList'
import TaskCard from '@/components/tasks/TaskCard'
import TaskDetails from '@/components/tasks/TaskDetails'
import TaskFilters from '@/components/tasks/TaskFilters'
import PathReplayViewer from '@/components/tasks/PathReplayViewer'
import DragDropTaskBoard from '@/components/tasks/DragDropTaskBoard'
import NLTaskCreator from '@/components/tasks/NLTaskCreator'
import ScheduledTasks from '@/components/tasks/ScheduledTasks'
import TaskPrioritizer from '@/components/tasks/TaskPrioritizer'
import RouteOptimizer from '@/components/robots/RouteOptimizer'
import ExportButton from '@/components/common/ExportButton'
import { useTaskManagement } from '@/hooks/useTaskManagement'
import { TasksSkeleton } from '@/components/common/LoadingSpinner'
import { useDebounce } from '@/hooks/useDebounce'
import { cn } from '@/lib/utils'
import type { ExtendedTask } from '@/components/tasks/mockTasks'

export default function Tasks() {
  const { tasks, loading, error, refetch } = useTaskManagement()

  // Tab state
  const [activeTab, setActiveTab] = useState<'active' | 'pending' | 'completed' | 'failed'>(
    'active'
  )

  // Selected task for detail modal
  const [selectedTask, setSelectedTask] = useState<ExtendedTask | null>(null)

  // Replay viewer task ID
  const [replayTaskId, setReplayTaskId] = useState<string | null>(null)

  // Filter state
  const [search, setSearch] = useState('')
  const [priorityFilter, setPriorityFilter] = useState('')
  const [robotFilter, setRobotFilter] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list')
  const [showBoardView, setShowBoardView] = useState(false)

  // Debounce search input (300ms)
  const debouncedSearch = useDebounce(search, 300)

  function handleClearFilters() {
    setSearch('')
    setPriorityFilter('')
    setRobotFilter('')
    setDateFrom('')
    setDateTo('')
  }

  // Adapt API tasks to the extended format expected by components
  const adaptedTasks: ExtendedTask[] = useMemo(() => {
    return tasks.map((t: any) => ({
      id: t.id,
      title: t.title || `${t.type || 'Task'} Delivery`,
      description: t.description || t.specialInstructions || '',
      type: t.type || 'supplies',
      status: t.status === 'in_progress' ? 'active' : t.status,
      priority: t.priority || 'medium',
      assignedRobot: t.assignedRobotName || t.assignedRobot || null,
      pickupLocation: t.pickupLocation || '',
      deliveryLocation: t.deliveryLocation || '',
      progress: t.progress ?? 0,
      estimatedTime: t.estimatedTime || null,
      deadline: t.deadline || null,
      specialInstructions: t.specialInstructions || '',
      failureReason: t.failureReason || null,
      createdAt: t.createdAt || new Date().toISOString(),
      updatedAt: t.updatedAt || t.createdAt || new Date().toISOString(),
      completedAt: t.completedAt || null,
      assignedAt: t.assignedAt || null,
      startedAt: t.startedAt || null,
      events: t.events || [],
    }))
  }, [tasks])

  // Filter and categorize tasks
  const filteredTasks = useMemo(() => {
    let result = [...adaptedTasks]

    // Search filter (uses debounced value)
    if (debouncedSearch) {
      const q = debouncedSearch.toLowerCase()
      result = result.filter(
        (t) =>
          t.id.toLowerCase().includes(q) ||
          t.pickupLocation.toLowerCase().includes(q) ||
          t.deliveryLocation.toLowerCase().includes(q) ||
          (t.assignedRobot && t.assignedRobot.toLowerCase().includes(q)) ||
          (t.title && t.title.toLowerCase().includes(q))
      )
    }

    // Priority filter
    if (priorityFilter) {
      result = result.filter((t) => {
        if (priorityFilter === 'urgent') return t.priority === 'critical' || t.priority === 'urgent'
        return t.priority === priorityFilter
      })
    }

    // Robot filter
    if (robotFilter) {
      result = result.filter((t) => t.assignedRobot === robotFilter)
    }

    // Date range filter
    if (dateFrom) {
      const from = new Date(dateFrom)
      result = result.filter((t) => new Date(t.createdAt) >= from)
    }
    if (dateTo) {
      const to = new Date(dateTo)
      to.setHours(23, 59, 59, 999)
      result = result.filter((t) => new Date(t.createdAt) <= to)
    }

    return result
  }, [adaptedTasks, debouncedSearch, priorityFilter, robotFilter, dateFrom, dateTo])

  // Split by status
  const tasksByStatus = useMemo(() => {
    return {
      active: filteredTasks.filter((t) => t.status === 'active' || t.status === 'in_progress'),
      pending: filteredTasks.filter((t) => t.status === 'pending' || t.status === 'assigned'),
      completed: filteredTasks.filter((t) => t.status === 'completed'),
      failed: filteredTasks.filter((t) => t.status === 'failed' || t.status === 'cancelled'),
    }
  }, [filteredTasks])

  const counts = useMemo(
    () => ({
      active: tasksByStatus.active.length,
      pending: tasksByStatus.pending.length,
      completed: tasksByStatus.completed.length,
      failed: tasksByStatus.failed.length,
    }),
    [tasksByStatus]
  )

  const currentTasks = tasksByStatus[activeTab]

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center h-10 w-10 rounded-lg bg-primary/15 text-primary">
            <ClipboardList className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">Task Management</h1>
            <p className="text-sm text-muted-foreground">
              Create, assign, and monitor robot delivery tasks
            </p>
          </div>
        </div>
        <div className="hidden lg:flex items-center gap-4 text-sm">
          <ExportButton
            getData={() => adaptedTasks}
            filename="roboops-tasks"
            headers={['Task ID', 'Type', 'Status', 'Priority', 'Robot', 'Pickup', 'Delivery', 'Created']}
            rowMapper={(t: ExtendedTask) => [t.id, t.type, t.status, t.priority, t.assignedRobot || '', t.pickupLocation, t.deliveryLocation, t.createdAt]}
          />
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-success animate-live-pulse" />
            <span className="text-muted-foreground">
              {counts.active} active
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-warning" />
            <span className="text-muted-foreground">
              {counts.pending} pending
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-muted-foreground" />
            <span className="text-muted-foreground">
              {adaptedTasks.length} total
            </span>
          </div>
        </div>
      </div>

      {/* AI Task Creator */}
      <NLTaskCreator />

      {/* Scheduled / Recurring Tasks */}
      <ScheduledTasks />

      {/* AI Task Prioritizer + Route Optimizer */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <TaskPrioritizer />
        <RouteOptimizer />
      </div>

      {/* Board View Toggle */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => setShowBoardView(false)}
          className={cn(
            'px-3 py-1.5 rounded-lg text-sm font-medium transition-all border',
            !showBoardView
              ? 'bg-primary text-primary-foreground border-primary'
              : 'bg-secondary text-muted-foreground border-border hover:text-foreground'
          )}
        >
          List View
        </button>
        <button
          onClick={() => setShowBoardView(true)}
          className={cn(
            'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all border',
            showBoardView
              ? 'bg-primary text-primary-foreground border-primary'
              : 'bg-secondary text-muted-foreground border-border hover:text-foreground'
          )}
        >
          <Kanban className="h-3.5 w-3.5" />
          Board View
        </button>
      </div>

      {/* Loading indicator - skeleton */}
      {loading && adaptedTasks.length === 0 && (
        <TasksSkeleton />
      )}

      {/* Error state */}
      {error && adaptedTasks.length === 0 && (
        <div className="rounded-lg border border-border bg-card p-8 text-center animate-fade-in">
          <div className="mb-3 animate-float">
            <AlertCircle className="h-8 w-8 text-destructive mx-auto" />
          </div>
          <p className="text-sm text-muted-foreground mb-3">{error}. Tasks will appear once the backend is running.</p>
          <button
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-secondary text-foreground rounded-lg hover:bg-secondary/80 transition-all duration-200 border border-border hover:scale-[1.02]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      )}

      {/* Board View */}
      {showBoardView && (
        <DragDropTaskBoard tasks={adaptedTasks} onTaskUpdated={refetch} />
      )}

      {/* Main Layout */}
      {!showBoardView && (
      <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
        {/* Left: Filters + Task List/Grid */}
        <div className="xl:col-span-3 space-y-0">
          <TaskFilters
            search={search}
            onSearchChange={setSearch}
            priorityFilter={priorityFilter}
            onPriorityFilterChange={setPriorityFilter}
            robotFilter={robotFilter}
            onRobotFilterChange={setRobotFilter}
            dateFrom={dateFrom}
            onDateFromChange={setDateFrom}
            dateTo={dateTo}
            onDateToChange={setDateTo}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            onClearFilters={handleClearFilters}
          />

          {viewMode === 'list' ? (
            <TaskList
              tasks={currentTasks}
              activeTab={activeTab}
              onTabChange={setActiveTab}
              onViewTask={(task) => setSelectedTask(task)}
              counts={counts}
            />
          ) : (
            <div>
              {/* Tab bar for grid mode */}
              <div className="flex items-center border-b border-border mb-4 bg-card rounded-t-lg px-1">
                {(
                  [
                    { key: 'active' as const, label: 'Active' },
                    { key: 'pending' as const, label: 'Pending' },
                    { key: 'completed' as const, label: 'Completed' },
                    { key: 'failed' as const, label: 'Failed' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => setActiveTab(tab.key)}
                    className={`relative flex items-center gap-2 px-4 py-3.5 text-sm font-medium transition-colors ${
                      activeTab === tab.key
                        ? 'text-primary'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {tab.label}
                    <span
                      className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-xs font-semibold ${
                        activeTab === tab.key
                          ? 'bg-primary/15 text-primary'
                          : 'bg-secondary text-muted-foreground'
                      }`}
                    >
                      {counts[tab.key]}
                    </span>
                    {activeTab === tab.key && (
                      <div className="absolute bottom-0 left-2 right-2 h-0.5 bg-primary rounded-full" />
                    )}
                  </button>
                ))}
              </div>

              {/* Card Grid */}
              {currentTasks.length === 0 ? (
                <div className="rounded-lg border border-border bg-card p-16 flex items-center justify-center">
                  <div className="text-center">
                    <p className="text-lg font-semibold text-foreground mb-1">
                      No {activeTab} tasks
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Tasks with this status will appear here.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {currentTasks.map((task) => (
                    <div key={task.id} className="relative">
                      <TaskCard
                        task={task}
                        onClick={(t) => setSelectedTask(t)}
                      />
                      {(task.status === 'completed') && (
                        <button
                          onClick={(e) => { e.stopPropagation(); setReplayTaskId(task.id) }}
                          className="absolute top-2 right-2 flex items-center gap-1 px-2 py-1 rounded-md bg-primary/20 text-primary text-[10px] font-medium hover:bg-primary/30 transition-colors z-10"
                        >
                          <Play className="h-3 w-3" />
                          Replay
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Task Creator */}
        <div className="xl:col-span-1">
          <TaskCreator />
        </div>
      </div>
      )}

      {/* Task Details Modal */}
      {selectedTask && (
        <TaskDetails
          task={selectedTask}
          isOpen={!!selectedTask}
          onClose={() => setSelectedTask(null)}
        />
      )}

      {/* Path Replay Viewer */}
      {replayTaskId && (
        <PathReplayViewer
          taskId={replayTaskId}
          isOpen={!!replayTaskId}
          onClose={() => setReplayTaskId(null)}
        />
      )}
    </div>
  )
}
