import { useState, useEffect, useCallback, useRef } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/utils'

// ── Types ─────────────────────────────────────────────────────────────────

interface MockOperator {
  id: string
  name: string
  role: string
  color: string
  cursorColor: string
  labelBg: string
}

interface CursorState {
  x: number
  y: number
  visible: boolean
  nearComponent: string | null
}

// ── Constants ─────────────────────────────────────────────────────────────

const MOCK_OPERATORS: MockOperator[] = [
  {
    id: 'op-sarah',
    name: 'Dr. Sarah',
    role: 'Admin',
    color: '#3b82f6',
    cursorColor: '#3b82f6',
    labelBg: 'bg-blue-500',
  },
  {
    id: 'op-mike',
    name: 'Nurse Mike',
    role: 'Operator',
    color: '#22c55e',
    cursorColor: '#22c55e',
    labelBg: 'bg-green-500',
  },
]

const COMPONENT_ZONES = [
  { name: 'Fleet Overview', minX: 0.05, maxX: 0.95, minY: 0.1, maxY: 0.2 },
  { name: 'Live Map', minX: 0.05, maxX: 0.6, minY: 0.25, maxY: 0.55 },
  { name: 'Task Queue', minX: 0.65, maxX: 0.95, minY: 0.25, maxY: 0.45 },
  { name: 'Robot Fleet', minX: 0.05, maxX: 0.95, minY: 0.6, maxY: 0.85 },
]

const MOVE_INTERVAL_MIN = 2000
const MOVE_INTERVAL_MAX = 3000

// ── Cursor SVG ────────────────────────────────────────────────────────────

function CursorSvg({ color }: { color: string }) {
  return (
    <svg width="16" height="20" viewBox="0 0 16 20" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M1 1L6.5 18L8.5 11L15 9L1 1Z"
        fill={color}
        stroke="white"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

// ── Component ─────────────────────────────────────────────────────────────

export default function LiveCursors() {
  const [cursors, setCursors] = useState<Map<string, CursorState>>(new Map())
  const [showCursors, setShowCursors] = useState(true)
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map())

  const moveCursor = useCallback((operatorId: string) => {
    const viewportW = window.innerWidth
    const viewportH = window.innerHeight

    // Generate a new position within the visible area (avoid edges)
    const x = Math.random() * (viewportW * 0.85) + viewportW * 0.08
    const y = Math.random() * (viewportH * 0.7) + viewportH * 0.15

    // Check if near a component zone
    const relX = x / viewportW
    const relY = y / viewportH
    let nearComponent: string | null = null
    for (const zone of COMPONENT_ZONES) {
      if (relX >= zone.minX && relX <= zone.maxX && relY >= zone.minY && relY <= zone.maxY) {
        nearComponent = zone.name
        break
      }
    }

    setCursors((prev) => {
      const next = new Map(prev)
      next.set(operatorId, { x, y, visible: true, nearComponent })
      return next
    })

    // Schedule next move
    const delay = MOVE_INTERVAL_MIN + Math.random() * (MOVE_INTERVAL_MAX - MOVE_INTERVAL_MIN)
    const timer = setTimeout(() => moveCursor(operatorId), delay)
    timersRef.current.set(operatorId, timer)
  }, [])

  useEffect(() => {
    if (!showCursors) return

    // Start each mock operator's cursor after a staggered delay
    MOCK_OPERATORS.forEach((op, i) => {
      const initialDelay = (i + 1) * 1500
      const timer = setTimeout(() => moveCursor(op.id), initialDelay)
      timersRef.current.set(`init-${op.id}`, timer)
    })

    return () => {
      timersRef.current.forEach((timer) => clearTimeout(timer))
      timersRef.current.clear()
    }
  }, [showCursors, moveCursor])

  // Clean up cursors when toggled off
  useEffect(() => {
    if (!showCursors) {
      timersRef.current.forEach((timer) => clearTimeout(timer))
      timersRef.current.clear()
      setCursors(new Map())
    }
  }, [showCursors])

  const onlineCount = MOCK_OPERATORS.length + 1 // +1 for current user

  return (
    <>
      {/* Cursors rendered via portal */}
      {showCursors &&
        createPortal(
          <>
            {MOCK_OPERATORS.map((op) => {
              const cursor = cursors.get(op.id)
              if (!cursor || !cursor.visible) return null

              return (
                <div
                  key={op.id}
                  className="fixed pointer-events-none z-[9999]"
                  style={{
                    left: cursor.x,
                    top: cursor.y,
                    transition: 'left 1.2s cubic-bezier(0.25, 0.46, 0.45, 0.94), top 1.2s cubic-bezier(0.25, 0.46, 0.45, 0.94)',
                  }}
                >
                  {/* Cursor pointer */}
                  <CursorSvg color={op.cursorColor} />

                  {/* Name label */}
                  <div
                    className={cn(
                      'absolute top-4 left-3 flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium text-white whitespace-nowrap shadow-lg',
                      op.labelBg
                    )}
                  >
                    {op.name} ({op.role})
                  </div>

                  {/* "Viewing this" tooltip when near a component */}
                  {cursor.nearComponent && (
                    <div className="absolute top-8 left-3 px-2 py-1 rounded-md bg-background/95 border border-border text-[9px] text-muted-foreground whitespace-nowrap shadow-md backdrop-blur-sm animate-fade-in">
                      {op.name} is viewing {cursor.nearComponent}
                    </div>
                  )}
                </div>
              )
            })}
          </>,
          document.body
        )}

      {/* Status bar at bottom */}
      <div className="fixed bottom-3 right-3 z-[9998] flex items-center gap-2">
        {/* Online indicator */}
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-card/95 border border-border shadow-lg backdrop-blur-sm text-xs">
          <div className="flex items-center gap-1">
            {MOCK_OPERATORS.map((op) => (
              <span
                key={op.id}
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: op.color }}
                title={`${op.name} (${op.role})`}
              />
            ))}
            <span className="h-2 w-2 rounded-full bg-foreground" title="You" />
          </div>
          <span className="text-muted-foreground font-medium">{onlineCount} online</span>
        </div>

        {/* Toggle button */}
        <button
          onClick={() => setShowCursors(!showCursors)}
          className={cn(
            'px-2.5 py-1.5 rounded-full text-[10px] font-medium border shadow-lg backdrop-blur-sm transition-all',
            showCursors
              ? 'bg-primary/15 text-primary border-primary/30 hover:bg-primary/25'
              : 'bg-card/95 text-muted-foreground border-border hover:text-foreground'
          )}
        >
          {showCursors ? 'Hide Cursors' : 'Show Cursors'}
        </button>
      </div>
    </>
  )
}
