import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { Terminal, Maximize2, Minimize2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAppSelector } from '@/store/hooks'

type EventType = 'TASK' | 'ALERT' | 'ROBOT' | 'SYSTEM' | 'AI' | 'EMERGENCY'

interface FeedEvent {
  id: string
  type: EventType
  message: string
  timestamp: string
}

type FilterType = 'All' | 'Tasks' | 'Alerts' | 'Robots' | 'AI'

const typeColorMap: Record<EventType, string> = {
  TASK: 'text-green-400',
  ALERT: 'text-orange-400',
  ROBOT: 'text-blue-400',
  SYSTEM: 'text-gray-400',
  AI: 'text-purple-400',
  EMERGENCY: 'text-red-400',
}

const filterTypeMapping: Record<FilterType, EventType[] | null> = {
  All: null,
  Tasks: ['TASK'],
  Alerts: ['ALERT', 'EMERGENCY'],
  Robots: ['ROBOT'],
  AI: ['AI'],
}

const MAX_EVENTS = 100

function formatTime(ts: string): string {
  const d = new Date(ts)
  return d.toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

export default function ActivityFeed() {
  const [events, setEvents] = useState<FeedEvent[]>([])
  const [filter, setFilter] = useState<FilterType>('All')
  const [expanded, setExpanded] = useState(false)
  const [autoScroll, setAutoScroll] = useState(true)
  const scrollRef = useRef<HTMLDivElement>(null)
  const prevAlertsRef = useRef<string>('')
  const prevTasksRef = useRef<string>('')
  const prevRobotsRef = useRef<string>('')

  const alerts = useAppSelector((state) => state.alerts.alerts)
  const tasks = useAppSelector((state) => state.tasks.tasks)
  const robots = useAppSelector((state) => state.robots.robots)

  // Add a new event to the ring buffer
  const pushEvent = useCallback((type: EventType, message: string) => {
    const event: FeedEvent = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      type,
      message,
      timestamp: new Date().toISOString(),
    }
    setEvents((prev) => {
      const next = [...prev, event]
      if (next.length > MAX_EVENTS) {
        return next.slice(next.length - MAX_EVENTS)
      }
      return next
    })
  }, [])

  // Track alert changes
  useEffect(() => {
    const key = alerts.map((a) => a.id).join(',')
    if (prevAlertsRef.current === key) return
    const prevIds = new Set(prevAlertsRef.current.split(',').filter(Boolean))
    prevAlertsRef.current = key

    for (const alert of alerts) {
      if (!prevIds.has(alert.id)) {
        const type: EventType = alert.severity === 'critical' ? 'EMERGENCY' : 'ALERT'
        pushEvent(type, `${alert.severity.toUpperCase()}: ${alert.message}`)
      }
    }
  }, [alerts, pushEvent])

  // Track task changes
  useEffect(() => {
    const key = tasks.map((t) => `${t.id}:${t.status}`).join(',')
    if (prevTasksRef.current === key) return
    const prevMap = new Map<string, string>()
    for (const part of prevTasksRef.current.split(',').filter(Boolean)) {
      const [id, status] = part.split(':')
      if (id && status) prevMap.set(id, status)
    }
    prevTasksRef.current = key

    for (const task of tasks) {
      const prevStatus = prevMap.get(task.id)
      if (prevStatus === undefined) {
        // New task
        pushEvent('TASK', `Task created: ${task.title ?? task.id} [${task.priority}]`)
      } else if (prevStatus !== task.status) {
        // Status changed
        if (task.status === 'completed') {
          pushEvent('TASK', `Task completed: ${task.title ?? task.id}`)
        } else if (task.status === 'assigned' || task.status === 'in_progress') {
          pushEvent(
            'TASK',
            `Task ${task.status.replace('_', ' ')}: ${task.title ?? task.id}${task.assignedRobotName ? ` -> ${task.assignedRobotName}` : ''}`
          )
        } else if (task.status === 'failed') {
          pushEvent('TASK', `Task failed: ${task.title ?? task.id}`)
        }
      }
    }
  }, [tasks, pushEvent])

  // Track robot status changes
  useEffect(() => {
    const key = robots.map((r) => `${r.id}:${r.status}:${r.battery}`).join(',')
    if (prevRobotsRef.current === key) return
    const prevMap = new Map<string, string>()
    for (const part of prevRobotsRef.current.split(',').filter(Boolean)) {
      const segments = part.split(':')
      if (segments[0] && segments[1]) prevMap.set(segments[0], segments[1])
    }
    prevRobotsRef.current = key

    for (const robot of robots) {
      const prevStatus = prevMap.get(robot.id)
      if (prevStatus !== undefined && prevStatus !== robot.status) {
        pushEvent('ROBOT', `${robot.name}: ${prevStatus} -> ${robot.status}`)
      }
    }
  }, [robots, pushEvent])

  // Add initial system event
  useEffect(() => {
    pushEvent('SYSTEM', 'Activity feed initialized')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Auto-scroll
  useEffect(() => {
    if (autoScroll && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [events, autoScroll])

  // Detect user scrolling up
  const handleScroll = useCallback(() => {
    if (!scrollRef.current) return
    const { scrollTop, scrollHeight, clientHeight } = scrollRef.current
    const isAtBottom = scrollHeight - scrollTop - clientHeight < 40
    setAutoScroll(isAtBottom)
  }, [])

  // Filtered events
  const filteredEvents = useMemo(() => {
    const types = filterTypeMapping[filter]
    if (!types) return events
    return events.filter((e) => types.includes(e.type))
  }, [events, filter])

  const filters: FilterType[] = ['All', 'Tasks', 'Alerts', 'Robots', 'AI']

  return (
    <div
      className={cn(
        'bg-gray-950 border border-border rounded-lg overflow-hidden transition-all duration-300',
        expanded ? 'max-h-[600px]' : 'max-h-[320px]'
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-border/50 bg-gray-900/80">
        <div className="flex items-center gap-2">
          <Terminal className="h-4 w-4 text-green-400" />
          <span className="text-sm font-semibold text-foreground font-mono">Activity Feed</span>
          <span className="text-[10px] text-muted-foreground font-mono">
            ({filteredEvents.length} events)
          </span>
        </div>
        <div className="flex items-center gap-1">
          {!autoScroll && (
            <button
              onClick={() => {
                setAutoScroll(true)
                if (scrollRef.current) {
                  scrollRef.current.scrollTop = scrollRef.current.scrollHeight
                }
              }}
              className="px-2 py-0.5 rounded text-[10px] font-mono bg-yellow-500/20 text-yellow-400 hover:bg-yellow-500/30 transition-colors"
            >
              Resume scroll
            </button>
          )}
          <button
            onClick={() => setExpanded(!expanded)}
            className="p-1.5 rounded text-muted-foreground hover:text-foreground hover:bg-gray-800 transition-colors"
            title={expanded ? 'Compact view' : 'Expanded view'}
          >
            {expanded ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Filter bar */}
      <div className="flex items-center gap-1 px-3 py-1.5 border-b border-border/30 bg-gray-900/50">
        {filters.map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={cn(
              'px-2 py-0.5 rounded text-[10px] font-mono font-medium transition-colors',
              filter === f
                ? 'bg-primary/20 text-primary'
                : 'text-muted-foreground hover:text-foreground hover:bg-gray-800'
            )}
          >
            {f}
          </button>
        ))}
      </div>

      {/* Terminal output */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className={cn(
          'overflow-y-auto font-mono text-xs leading-relaxed px-3 py-2',
          expanded ? 'max-h-[490px]' : 'max-h-[220px]'
        )}
      >
        {filteredEvents.length === 0 ? (
          <p className="text-muted-foreground py-4 text-center">
            No events to display. Waiting for activity...
          </p>
        ) : (
          filteredEvents.map((event) => (
            <div key={event.id} className="flex gap-2 py-0.5 hover:bg-gray-900/50 rounded px-1">
              <span className="text-muted-foreground shrink-0 select-none">
                {formatTime(event.timestamp)}
              </span>
              <span
                className={cn(
                  'shrink-0 font-bold select-none',
                  typeColorMap[event.type],
                  event.type === 'EMERGENCY' && 'animate-pulse'
                )}
              >
                [{event.type}]
              </span>
              <span className="text-gray-300">{event.message}</span>
            </div>
          ))
        )}

        {/* Blinking cursor */}
        <div className="flex items-center gap-1 py-0.5 px-1">
          <span className="text-green-400">{'>'}</span>
          <span className="inline-block w-2 h-3.5 bg-green-400 animate-pulse" />
        </div>
      </div>
    </div>
  )
}
