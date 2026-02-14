import { useState, useEffect, useRef, useCallback } from 'react'
import {
  Camera,
  X,
  ChevronDown,
  Battery,
  Gauge,
  MapPin,
  Layers,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAppSelector } from '@/store/hooks'
import type { Robot } from '@/store/slices/robotsSlice'

// ── Constants ─────────────────────────────────────────────────────────────

const FPV_WIDTH = 480
const FPV_HEIGHT = 320
const GREEN_TINT = 'rgba(0, 255, 80, 0.06)'
const SCANLINE_COLOR = 'rgba(0, 255, 80, 0.03)'

const ROOM_LABELS = [
  'Room 101', 'Room 102', 'Room 103', 'Room 104', 'Room 105',
  'Room 106', 'Room 107', 'Room 108', 'Room 110',
  'Pharmacy', 'Laboratory', 'Nurse Station', 'Supply Storage',
  'Radiology', 'Emergency Ward', 'ICU',
]

// ── Component ─────────────────────────────────────────────────────────────

interface RobotFPVProps {
  onClose: () => void
}

export default function RobotFPV({ onClose }: RobotFPVProps) {
  const robots = useAppSelector((state) => state.robots.robots)
  const [selectedRobotId, setSelectedRobotId] = useState<string>(
    robots[0]?.id ?? ''
  )
  const [showDropdown, setShowDropdown] = useState(false)
  const [recBlink, setRecBlink] = useState(true)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const animFrameRef = useRef<number>(0)
  const shakeRef = useRef({ x: 0, y: 0 })
  const sweepRef = useRef(0)
  const dragRef = useRef({ dragging: false, startX: 0, startY: 0, panelX: 0, panelY: 0 })
  const [panelPos, setPanelPos] = useState({ x: 40, y: 40 })

  const selectedRobot: Robot | undefined = robots.find(
    (r) => r.id === selectedRobotId
  )

  // REC blink
  useEffect(() => {
    const interval = setInterval(() => setRecBlink((v) => !v), 800)
    return () => clearInterval(interval)
  }, [])

  // Room labels derived from robot position (deterministic based on position)
  const getRoomLabels = useCallback((robot: Robot) => {
    const seed = Math.floor(robot.position.x * 3 + robot.position.y * 7)
    const labels: string[] = []
    for (let i = 0; i < 4; i++) {
      labels.push(ROOM_LABELS[(seed + i) % ROOM_LABELS.length])
    }
    return labels
  }, [])

  // Canvas drawing
  const drawFrame = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const robot = selectedRobot

    const w = canvas.width
    const h = canvas.height

    // Clear
    ctx.fillStyle = '#0a0a0a'
    ctx.fillRect(0, 0, w, h)

    // Camera shake for moving robot
    if (robot && robot.speed > 0.1) {
      shakeRef.current = {
        x: (Math.random() - 0.5) * robot.speed * 3,
        y: (Math.random() - 0.5) * robot.speed * 2,
      }
    } else {
      shakeRef.current = { x: 0, y: 0 }
    }

    ctx.save()
    ctx.translate(shakeRef.current.x, shakeRef.current.y)

    // ── Corridor perspective ──────────────────────────────────
    const vpX = w / 2
    const vpY = h * 0.38

    // Floor
    ctx.fillStyle = '#1a1a2e'
    ctx.beginPath()
    ctx.moveTo(0, h)
    ctx.lineTo(w, h)
    ctx.lineTo(vpX + 60, vpY + 20)
    ctx.lineTo(vpX - 60, vpY + 20)
    ctx.closePath()
    ctx.fill()

    // Floor grid lines
    ctx.strokeStyle = 'rgba(0, 255, 80, 0.08)'
    ctx.lineWidth = 1
    for (let i = 0; i < 8; i++) {
      const t = i / 8
      const y = vpY + 20 + (h - vpY - 20) * t
      const spread = 60 + (w / 2 - 60) * t
      ctx.beginPath()
      ctx.moveTo(vpX - spread, y)
      ctx.lineTo(vpX + spread, y)
      ctx.stroke()
    }

    // Ceiling
    ctx.fillStyle = '#0d0d1a'
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(w, 0)
    ctx.lineTo(vpX + 60, vpY - 20)
    ctx.lineTo(vpX - 60, vpY - 20)
    ctx.closePath()
    ctx.fill()

    // Ceiling lights
    for (let i = 0; i < 5; i++) {
      const t = i / 5
      const y = (vpY - 20) * (1 - t) + 5 * t
      const lx = vpX - 15 * (1 - t)
      const lw = 30 * (1 - t)
      ctx.fillStyle = `rgba(255, 255, 200, ${0.3 * (1 - t)})`
      ctx.fillRect(lx, y, lw, 2)
    }

    // Left wall
    ctx.fillStyle = '#16213e'
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(vpX - 60, vpY - 20)
    ctx.lineTo(vpX - 60, vpY + 20)
    ctx.lineTo(0, h)
    ctx.closePath()
    ctx.fill()

    // Right wall
    ctx.fillStyle = '#16213e'
    ctx.beginPath()
    ctx.moveTo(w, 0)
    ctx.lineTo(vpX + 60, vpY - 20)
    ctx.lineTo(vpX + 60, vpY + 20)
    ctx.lineTo(w, h)
    ctx.closePath()
    ctx.fill()

    // ── Room doors on walls ─────────────────────────────────
    const rooms = robot ? getRoomLabels(robot) : ['Room ???', 'Room ???', 'Room ???', 'Room ???']

    // Left side doors (2)
    for (let i = 0; i < 2; i++) {
      const t = 0.3 + i * 0.35
      const doorY = vpY + 20 + (h - vpY - 40) * t
      const doorH = 40 * (1 - t * 0.5)
      const doorW = 20 * (1 - t * 0.3)
      const doorX = (vpX - 60) * t * 0.5

      ctx.fillStyle = '#2a3f5f'
      ctx.fillRect(doorX, doorY - doorH, doorW, doorH)
      ctx.strokeStyle = 'rgba(0, 255, 80, 0.15)'
      ctx.lineWidth = 1
      ctx.strokeRect(doorX, doorY - doorH, doorW, doorH)

      // Door label
      ctx.fillStyle = 'rgba(0, 255, 80, 0.5)'
      ctx.font = `${Math.max(8, 10 - i * 2)}px monospace`
      ctx.fillText(rooms[i], doorX + 2, doorY - doorH - 3)
    }

    // Right side doors (2)
    for (let i = 0; i < 2; i++) {
      const t = 0.3 + i * 0.35
      const doorY = vpY + 20 + (h - vpY - 40) * t
      const doorH = 40 * (1 - t * 0.5)
      const doorW = 20 * (1 - t * 0.3)
      const doorX = w - (vpX - 60) * t * 0.5 - doorW

      ctx.fillStyle = '#2a3f5f'
      ctx.fillRect(doorX, doorY - doorH, doorW, doorH)
      ctx.strokeStyle = 'rgba(0, 255, 80, 0.15)'
      ctx.lineWidth = 1
      ctx.strokeRect(doorX, doorY - doorH, doorW, doorH)

      // Door label
      ctx.fillStyle = 'rgba(0, 255, 80, 0.5)'
      ctx.font = `${Math.max(8, 10 - i * 2)}px monospace`
      ctx.fillText(rooms[i + 2], doorX + 2, doorY - doorH - 3)
    }

    // ── Wall lines (perspective) ──────────────────────────────
    ctx.strokeStyle = 'rgba(0, 255, 80, 0.12)'
    ctx.lineWidth = 1

    // Left wall lines
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(vpX - 60, vpY - 20)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(0, h)
    ctx.lineTo(vpX - 60, vpY + 20)
    ctx.stroke()

    // Right wall lines
    ctx.beginPath()
    ctx.moveTo(w, 0)
    ctx.lineTo(vpX + 60, vpY - 20)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(w, h)
    ctx.lineTo(vpX + 60, vpY + 20)
    ctx.stroke()

    // ── Idle scan sweep ──────────────────────────────────────
    if (robot && robot.speed < 0.1) {
      sweepRef.current = (sweepRef.current + 2) % 360
      const sweepX = vpX + Math.sin((sweepRef.current * Math.PI) / 180) * 80
      ctx.strokeStyle = 'rgba(0, 255, 80, 0.2)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(vpX, h)
      ctx.lineTo(sweepX, vpY)
      ctx.stroke()
    }

    ctx.restore()

    // ── Green tint overlay ────────────────────────────────────
    ctx.fillStyle = GREEN_TINT
    ctx.fillRect(0, 0, w, h)

    // ── Scanline effect ──────────────────────────────────────
    for (let y = 0; y < h; y += 3) {
      ctx.fillStyle = SCANLINE_COLOR
      ctx.fillRect(0, y, w, 1)
    }

    // ── HUD overlay ──────────────────────────────────────────
    ctx.fillStyle = 'rgba(0, 0, 0, 0.4)'
    ctx.fillRect(0, 0, w, 28)
    ctx.fillRect(0, h - 24, w, 24)

    // HUD text
    ctx.font = '11px monospace'

    // Top-left: Robot name
    ctx.fillStyle = '#00ff50'
    ctx.fillText(
      robot ? `${robot.name.toUpperCase()} [${robot.id}]` : 'NO SIGNAL',
      8,
      18
    )

    // Top-right: REC indicator
    if (recBlink) {
      ctx.fillStyle = '#ff3333'
      ctx.beginPath()
      ctx.arc(w - 50, 14, 4, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#ff3333'
      ctx.fillText('REC', w - 42, 18)
    }

    // Top center: battery
    if (robot) {
      const battText = `BAT: ${Math.round(robot.battery)}%`
      ctx.fillStyle = robot.battery < 20 ? '#ff3333' : '#00ff50'
      ctx.fillText(battText, vpX - 30, 18)
    }

    // Bottom bar
    ctx.fillStyle = '#00ff50'
    ctx.font = '10px monospace'
    if (robot) {
      ctx.fillText(`LOC: ${robot.location || 'Unknown'}`, 8, h - 8)
      ctx.fillText(`SPD: ${robot.speed.toFixed(2)} m/s`, 200, h - 8)
      ctx.fillText(`FLOOR: ${(robot as Record<string, unknown>).floor ?? 1}`, 320, h - 8)
    }

    // Timestamp
    const now = new Date()
    const ts = now.toLocaleTimeString('en-US', { hour12: false })
    ctx.fillStyle = '#00ff50'
    ctx.font = '10px monospace'
    ctx.fillText(ts, w - 70, h - 8)

    // Vignette effect (subtle)
    const gradient = ctx.createRadialGradient(
      w / 2, h / 2, w * 0.25,
      w / 2, h / 2, w * 0.7
    )
    gradient.addColorStop(0, 'rgba(0,0,0,0)')
    gradient.addColorStop(1, 'rgba(0,0,0,0.5)')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, w, h)
  }, [selectedRobot, recBlink, getRoomLabels])

  // Animation loop
  useEffect(() => {
    let running = true
    const loop = () => {
      if (!running) return
      drawFrame()
      animFrameRef.current = requestAnimationFrame(loop)
    }
    loop()
    return () => {
      running = false
      cancelAnimationFrame(animFrameRef.current)
    }
  }, [drawFrame])

  // Drag handlers
  const handleMouseDown = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      // Only allow dragging from the header area
      const target = e.target as HTMLElement
      if (!target.closest('[data-fpv-drag]')) return
      dragRef.current = {
        dragging: true,
        startX: e.clientX,
        startY: e.clientY,
        panelX: panelPos.x,
        panelY: panelPos.y,
      }
    },
    [panelPos]
  )

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!dragRef.current.dragging) return
      const dx = e.clientX - dragRef.current.startX
      const dy = e.clientY - dragRef.current.startY
      setPanelPos({
        x: dragRef.current.panelX + dx,
        y: dragRef.current.panelY + dy,
      })
    }
    const handleMouseUp = () => {
      dragRef.current.dragging = false
    }
    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', handleMouseUp)
    return () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
    }
  }, [])

  return (
    <div
      className="fixed z-50 rounded-lg border border-border bg-gray-950 shadow-2xl overflow-hidden"
      style={{
        left: panelPos.x,
        top: panelPos.y,
        width: FPV_WIDTH + 2,
      }}
      onMouseDown={handleMouseDown}
    >
      {/* Header - draggable */}
      <div
        data-fpv-drag
        className="flex items-center justify-between px-3 py-2 bg-gray-900/90 border-b border-border/50 cursor-move select-none"
      >
        <div className="flex items-center gap-2">
          <Camera className="h-4 w-4 text-green-400" />
          <span className="text-xs font-semibold text-foreground">
            Robot Cam
          </span>
        </div>
        <div className="flex items-center gap-2">
          {/* Robot selector */}
          <div className="relative">
            <button
              onClick={() => setShowDropdown(!showDropdown)}
              className="flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium bg-secondary text-foreground border border-border hover:bg-secondary/80 transition-colors"
            >
              {selectedRobot?.name ?? 'Select'}
              <ChevronDown className="h-3 w-3" />
            </button>
            {showDropdown && (
              <div className="absolute right-0 top-full mt-1 w-36 rounded border border-border bg-gray-900 shadow-lg z-50">
                {robots.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => {
                      setSelectedRobotId(r.id)
                      setShowDropdown(false)
                    }}
                    className={cn(
                      'w-full text-left px-3 py-1.5 text-[11px] hover:bg-secondary transition-colors',
                      r.id === selectedRobotId
                        ? 'text-green-400 font-semibold'
                        : 'text-foreground'
                    )}
                  >
                    {r.name}
                    <span className="text-muted-foreground ml-1">
                      ({r.id})
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
            title="Close"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Canvas */}
      <canvas
        ref={canvasRef}
        width={FPV_WIDTH}
        height={FPV_HEIGHT}
        className="block"
      />

      {/* Status bar */}
      {selectedRobot && (
        <div className="flex items-center gap-3 px-3 py-1.5 bg-gray-900/80 border-t border-border/50">
          <div className="flex items-center gap-1">
            <MapPin className="h-3 w-3 text-green-400" />
            <span className="text-[10px] text-muted-foreground truncate max-w-[120px]">
              {selectedRobot.location || 'Unknown'}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <Gauge className="h-3 w-3 text-green-400" />
            <span className="text-[10px] text-muted-foreground">
              {selectedRobot.speed.toFixed(2)} m/s
            </span>
          </div>
          <div className="flex items-center gap-1">
            <Battery className="h-3 w-3 text-green-400" />
            <span
              className={cn(
                'text-[10px]',
                selectedRobot.battery < 20
                  ? 'text-red-400'
                  : 'text-muted-foreground'
              )}
            >
              {Math.round(selectedRobot.battery)}%
            </span>
          </div>
          <div className="flex items-center gap-1">
            <Layers className="h-3 w-3 text-green-400" />
            <span className="text-[10px] text-muted-foreground">
              F{(selectedRobot as Record<string, unknown>).floor ?? 1}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
