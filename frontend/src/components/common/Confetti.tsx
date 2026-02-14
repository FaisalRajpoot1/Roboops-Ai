import { useEffect, useRef, useCallback } from 'react'
import { createPortal } from 'react-dom'

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  rotation: number
  rotationSpeed: number
  color: string
  size: number
  opacity: number
  shape: 'rect' | 'circle'
}

const DEFAULT_COLORS = [
  '#3b82f6', '#22c55e', '#eab308', '#ef4444',
  '#a855f7', '#ec4899', '#14b8a6', '#f97316',
]

const PARTICLE_COUNT = 120
const DURATION = 3000
const GRAVITY = 0.15
const WIND = 0.02

// Module-level trigger mechanism
let triggerFn: (() => void) | null = null

export function triggerConfetti() {
  triggerFn?.()
}

export default function Confetti() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const animationRef = useRef<number>(0)
  const particlesRef = useRef<Particle[]>([])
  const activeRef = useRef(false)

  const startConfetti = useCallback(() => {
    if (activeRef.current) return
    activeRef.current = true

    const canvas = canvasRef.current
    if (!canvas) return

    canvas.width = window.innerWidth
    canvas.height = window.innerHeight
    canvas.style.display = 'block'

    const particles: Particle[] = []
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      particles.push({
        x: Math.random() * canvas.width,
        y: -10 - Math.random() * 40,
        vx: (Math.random() - 0.5) * 8,
        vy: Math.random() * 3 + 2,
        rotation: Math.random() * 360,
        rotationSpeed: (Math.random() - 0.5) * 12,
        color: DEFAULT_COLORS[Math.floor(Math.random() * DEFAULT_COLORS.length)],
        size: Math.random() * 6 + 4,
        opacity: 1,
        shape: Math.random() > 0.5 ? 'rect' : 'circle',
      })
    }
    particlesRef.current = particles

    const startTime = performance.now()
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    function animate(currentTime: number) {
      if (!ctx || !canvas) return
      const elapsed = currentTime - startTime

      ctx.clearRect(0, 0, canvas.width, canvas.height)

      const fadeStart = DURATION * 0.6
      const globalOpacity = elapsed > fadeStart
        ? 1 - (elapsed - fadeStart) / (DURATION - fadeStart)
        : 1

      for (const p of particlesRef.current) {
        p.vy += GRAVITY
        p.vx += (Math.random() - 0.5) * WIND
        p.x += p.vx
        p.y += p.vy
        p.rotation += p.rotationSpeed
        p.opacity = Math.max(0, globalOpacity)

        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate((p.rotation * Math.PI) / 180)
        ctx.globalAlpha = p.opacity
        ctx.fillStyle = p.color

        if (p.shape === 'rect') {
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6)
        } else {
          ctx.beginPath()
          ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2)
          ctx.fill()
        }

        ctx.restore()
      }

      if (elapsed < DURATION) {
        animationRef.current = requestAnimationFrame(animate)
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        canvas.style.display = 'none'
        activeRef.current = false
      }
    }

    animationRef.current = requestAnimationFrame(animate)
  }, [])

  useEffect(() => {
    triggerFn = startConfetti
    return () => {
      triggerFn = null
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
      }
    }
  }, [startConfetti])

  return createPortal(
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-[200]"
      style={{ display: 'none' }}
    />,
    document.body
  )
}
