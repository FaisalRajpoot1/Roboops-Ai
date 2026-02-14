import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { MessageSquare, Filter, Bot, ArrowRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getSocket } from '@/services/websocket'

// ── Types ─────────────────────────────────────────────────────────────────

type MessageType =
  | 'corridor_clear'
  | 'path_blocked'
  | 'assistance_request'
  | 'task_handoff'
  | 'status_update'
  | 'warning'

interface RobotMessage {
  id: string
  fromRobotId: string
  fromRobotName: string
  toRobotId: string
  toRobotName: string
  message: string
  type: MessageType
  timestamp: string
}

// ── Constants ─────────────────────────────────────────────────────────────

const TYPE_BADGE: Record<MessageType, { label: string; className: string }> = {
  corridor_clear: {
    label: 'Clear',
    className: 'bg-green-500/15 text-green-400 border-green-500/25',
  },
  path_blocked: {
    label: 'Blocked',
    className: 'bg-orange-500/15 text-orange-400 border-orange-500/25',
  },
  assistance_request: {
    label: 'Assist',
    className: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/25',
  },
  task_handoff: {
    label: 'Handoff',
    className: 'bg-blue-500/15 text-blue-400 border-blue-500/25',
  },
  status_update: {
    label: 'Status',
    className: 'bg-gray-500/15 text-gray-400 border-gray-500/25',
  },
  warning: {
    label: 'Warning',
    className: 'bg-red-500/15 text-red-400 border-red-500/25',
  },
}

const ALL_TYPES: MessageType[] = [
  'corridor_clear',
  'path_blocked',
  'assistance_request',
  'task_handoff',
  'status_update',
  'warning',
]

const MAX_VISIBLE = 20

function formatTime(ts: string): string {
  const d = new Date(ts)
  return d.toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

// ── Component ─────────────────────────────────────────────────────────────

export default function RobotMessages() {
  const [messages, setMessages] = useState<RobotMessage[]>([])
  const [filterType, setFilterType] = useState<MessageType | 'all'>('all')
  const [showFilters, setShowFilters] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const autoScrollRef = useRef(true)

  // WebSocket listener
  useEffect(() => {
    const socket = getSocket()
    if (!socket) return

    const handleMessage = (data: unknown) => {
      if (data && typeof data === 'object') {
        const msg = data as RobotMessage
        setMessages((prev) => {
          const next = [...prev, msg]
          if (next.length > 50) {
            return next.slice(next.length - 50)
          }
          return next
        })
      }
    }

    socket.on('robot:message', handleMessage)
    return () => {
      socket.off('robot:message', handleMessage)
    }
  }, [])

  // Auto-scroll
  useEffect(() => {
    if (autoScrollRef.current && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages])

  const handleScroll = useCallback(() => {
    if (!scrollRef.current) return
    const { scrollTop, scrollHeight, clientHeight } = scrollRef.current
    autoScrollRef.current = scrollHeight - scrollTop - clientHeight < 40
  }, [])

  const filteredMessages = useMemo(() => {
    const filtered =
      filterType === 'all'
        ? messages
        : messages.filter((m) => m.type === filterType)
    return filtered.slice(-MAX_VISIBLE)
  }, [messages, filterType])

  return (
    <div className="rounded-lg border border-border bg-card overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border/50">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-cyan-400" />
          <span className="text-sm font-semibold text-foreground">
            Inter-Robot Comms
          </span>
          <span className="text-[10px] text-muted-foreground">
            ({messages.length})
          </span>
        </div>
        <button
          onClick={() => setShowFilters(!showFilters)}
          className={cn(
            'p-1.5 rounded text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors',
            showFilters && 'bg-secondary text-foreground'
          )}
          title="Filter messages"
        >
          <Filter className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Filter bar */}
      {showFilters && (
        <div className="flex flex-wrap items-center gap-1 px-3 py-2 border-b border-border/30 bg-secondary/30">
          <button
            onClick={() => setFilterType('all')}
            className={cn(
              'px-2 py-0.5 rounded text-[10px] font-medium transition-colors border',
              filterType === 'all'
                ? 'bg-primary/20 text-primary border-primary/30'
                : 'text-muted-foreground border-transparent hover:text-foreground hover:bg-secondary'
            )}
          >
            All
          </button>
          {ALL_TYPES.map((type) => {
            const badge = TYPE_BADGE[type]
            return (
              <button
                key={type}
                onClick={() => setFilterType(type)}
                className={cn(
                  'px-2 py-0.5 rounded text-[10px] font-medium transition-colors border',
                  filterType === type
                    ? badge.className
                    : 'text-muted-foreground border-transparent hover:text-foreground hover:bg-secondary'
                )}
              >
                {badge.label}
              </button>
            )
          })}
        </div>
      )}

      {/* Messages */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="overflow-y-auto max-h-[300px] p-3 space-y-2"
      >
        {filteredMessages.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-6">
            No messages yet. Robot communications will appear here...
          </p>
        ) : (
          filteredMessages.map((msg) => {
            const badge = TYPE_BADGE[msg.type]
            return (
              <div
                key={msg.id}
                className="animate-fade-in rounded-lg border border-border/40 bg-secondary/20 p-2.5"
              >
                {/* Sender -> Receiver */}
                <div className="flex items-center gap-1.5 mb-1.5">
                  <Bot className="h-3 w-3 text-cyan-400 shrink-0" />
                  <span className="text-[11px] font-semibold text-foreground">
                    {msg.fromRobotName}
                  </span>
                  <ArrowRight className="h-3 w-3 text-muted-foreground shrink-0" />
                  <span className="text-[11px] font-medium text-muted-foreground">
                    {msg.toRobotName}
                  </span>
                  <div className="flex-1" />
                  <span
                    className={cn(
                      'px-1.5 py-0.5 rounded text-[9px] font-semibold border',
                      badge.className
                    )}
                  >
                    {badge.label}
                  </span>
                </div>

                {/* Message bubble */}
                <div className="ml-4 pl-2 border-l-2 border-cyan-500/20">
                  <p className="text-xs text-gray-300 leading-relaxed">
                    {msg.message}
                  </p>
                </div>

                {/* Timestamp */}
                <div className="mt-1 text-right">
                  <span className="text-[9px] text-muted-foreground font-mono">
                    {formatTime(msg.timestamp)}
                  </span>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
