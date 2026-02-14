import { useEffect, useState, useRef, useCallback } from 'react'
import { cn } from '@/lib/utils'
import { useAppSelector } from '@/store/hooks'
import api from '@/services/api'
import {
  Bot,
  ClipboardList,
  CirclePause,
  HeartPulse,
  Package,
  Clock,
  TrendingUp,
  TrendingDown,
  ArrowUp,
  ArrowDown,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

interface StatCard {
  label: string
  value: string
  numericValue: number
  subtitle: string
  icon: LucideIcon
  iconColor: string
  iconBg: string
  change: number
  changeLabel: string
}

/** Live animated number that transitions from previous value to new value */
function AnimatedValue({ value, suffix = '' }: { value: string; suffix?: string }) {
  const [displayValue, setDisplayValue] = useState('0')
  const prevNumericRef = useRef<number>(0)
  const [flash, setFlash] = useState(false)
  const [direction, setDirection] = useState<'up' | 'down' | null>(null)
  const [glowing, setGlowing] = useState(false)
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const dirTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const glowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isFirstRender = useRef(true)
  const rafRef = useRef<number>(0)

  const clearTimers = useCallback(() => {
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current)
    if (dirTimerRef.current) clearTimeout(dirTimerRef.current)
    if (glowTimerRef.current) clearTimeout(glowTimerRef.current)
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
  }, [])

  useEffect(() => {
    // Parse numeric part
    const numericStr = value.replace(/[^0-9.]/g, '')
    const target = parseFloat(numericStr)

    if (isNaN(target) || value === '--') {
      setDisplayValue(value)
      return
    }

    const isPercent = value.includes('%')
    const isDecimal = value.includes('.')
    const duration = 600
    const startTime = performance.now()
    const startVal = isFirstRender.current ? 0 : prevNumericRef.current

    // Show change indicators only after first render
    if (!isFirstRender.current && target !== startVal) {
      setFlash(true)
      setGlowing(true)
      setDirection(target > startVal ? 'up' : 'down')

      flashTimerRef.current = setTimeout(() => setFlash(false), 600)
      dirTimerRef.current = setTimeout(() => setDirection(null), 1200)
      glowTimerRef.current = setTimeout(() => setGlowing(false), 800)
    }

    isFirstRender.current = false

    function animate(currentTime: number) {
      const elapsed = currentTime - startTime
      const progress = Math.min(elapsed / duration, 1)
      // Ease-out cubic
      const eased = 1 - Math.pow(1 - progress, 3)
      const current = startVal + (target - startVal) * eased

      if (isDecimal) {
        setDisplayValue(current.toFixed(1) + (isPercent ? '%' : suffix))
      } else {
        setDisplayValue(Math.round(current) + (isPercent ? '%' : suffix))
      }

      if (progress < 1) {
        rafRef.current = requestAnimationFrame(animate)
      }
    }

    rafRef.current = requestAnimationFrame(animate)
    prevNumericRef.current = target

    return clearTimers
  }, [value, suffix, clearTimers])

  return (
    <span className="relative inline-flex items-center gap-1">
      <span
        className={cn(
          'animate-count-up transition-colors duration-300',
          flash && 'text-primary',
          glowing && 'stat-value-glow'
        )}
      >
        {displayValue}
      </span>
      {direction && (
        <span className="animate-fade-in inline-flex">
          {direction === 'up' ? (
            <ArrowUp className="h-3 w-3 text-green-400" />
          ) : (
            <ArrowDown className="h-3 w-3 text-red-400" />
          )}
        </span>
      )}
    </span>
  )
}

/** Stagger delay class for each card index */
const staggerClasses = [
  'animate-slide-up-delay-1',
  'animate-slide-up-delay-2',
  'animate-slide-up-delay-3',
  'animate-slide-up-delay-4',
  'animate-slide-up-delay-5',
  'animate-slide-up-delay-6',
]

export default function FleetOverview() {
  const robots = useAppSelector((state) => state.robots.robots)
  const tasks = useAppSelector((state) => state.tasks.tasks)
  const [dashboardStats, setDashboardStats] = useState<Record<string, any> | null>(null)

  useEffect(() => {
    api.get('/analytics/dashboard')
      .then((res) => {
        const data = res.data?.data ?? res.data
        setDashboardStats(data)
      })
      .catch(() => {
        // Silently fail - we'll compute from local state instead
      })
  }, [])

  const totalRobots = robots.length
  const idleRobots = robots.filter((r) => r.status === 'idle').length
  const onlineRobots = robots.filter((r) => r.status !== 'offline').length
  const activeTasks = tasks.filter(
    (t) => t.status === 'active' || t.status === 'in_progress'
  ).length

  // Use dashboard stats if available, otherwise compute from local state
  const deliveries = dashboardStats?.deliveriesToday ?? dashboardStats?.completedTasks ?? tasks.filter((t) => t.status === 'completed').length
  const avgTime = dashboardStats?.avgDeliveryTime ?? 0
  const fleetHealth = totalRobots > 0
    ? Math.round((onlineRobots / totalRobots) * 100)
    : 0

  const stats: StatCard[] = [
    {
      label: 'Total Robots',
      value: String(totalRobots || '0'),
      numericValue: totalRobots,
      subtitle: `${onlineRobots} online`,
      icon: Bot,
      iconColor: 'text-blue-400',
      iconBg: 'bg-blue-500/10',
      change: 0,
      changeLabel: totalRobots === onlineRobots ? 'all online' : `${totalRobots - onlineRobots} offline`,
    },
    {
      label: 'Active Tasks',
      value: String(activeTasks),
      numericValue: activeTasks,
      subtitle: 'in progress',
      icon: ClipboardList,
      iconColor: 'text-green-400',
      iconBg: 'bg-green-500/10',
      change: dashboardStats?.activeTasksChange ?? 0,
      changeLabel: 'vs yesterday',
    },
    {
      label: 'Idle Robots',
      value: String(idleRobots),
      numericValue: idleRobots,
      subtitle: 'available',
      icon: CirclePause,
      iconColor: 'text-yellow-400',
      iconBg: 'bg-yellow-500/10',
      change: 0,
      changeLabel: 'ready for tasks',
    },
    {
      label: 'Fleet Health',
      value: `${fleetHealth}%`,
      numericValue: fleetHealth,
      subtitle: 'score',
      icon: HeartPulse,
      iconColor: 'text-emerald-400',
      iconBg: 'bg-emerald-500/10',
      change: dashboardStats?.fleetHealthChange ?? 0,
      changeLabel: 'vs last week',
    },
    {
      label: "Today's Deliveries",
      value: String(deliveries),
      numericValue: typeof deliveries === 'number' ? deliveries : 0,
      subtitle: 'completed',
      icon: Package,
      iconColor: 'text-purple-400',
      iconBg: 'bg-purple-500/10',
      change: dashboardStats?.deliveriesTodayChange ?? 0,
      changeLabel: 'vs yesterday',
    },
    {
      label: 'Avg Delivery Time',
      value: avgTime ? avgTime.toFixed(1) : '--',
      numericValue: avgTime || 0,
      subtitle: avgTime ? 'min' : '',
      icon: Clock,
      iconColor: 'text-cyan-400',
      iconBg: 'bg-cyan-500/10',
      change: dashboardStats?.avgDeliveryTimeChange ?? 0,
      changeLabel: 'vs last week',
    },
  ]

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
      {stats.map((stat, index) => (
        <div
          key={stat.label}
          className={cn(
            'relative overflow-hidden rounded-lg border border-border bg-card p-4',
            'card-hover-lift hover:border-primary/30',
            staggerClasses[index] || 'animate-slide-up'
          )}
        >
          {/* Background glow */}
          <div
            className={cn(
              'absolute -top-8 -right-8 h-24 w-24 rounded-full opacity-5 blur-2xl',
              stat.iconBg.replace('/10', '/100')
            )}
          />

          <div className="relative">
            {/* Icon and label */}
            <div className="flex items-center justify-between mb-3">
              <div className={cn('flex items-center justify-center h-9 w-9 rounded-lg', stat.iconBg)}>
                <stat.icon className={cn('h-4.5 w-4.5', stat.iconColor)} />
              </div>
            </div>

            {/* Value with count-up animation */}
            <div className="flex items-baseline gap-1.5 mb-1">
              <span className="text-2xl font-bold text-foreground tracking-tight tabular-nums">
                <AnimatedValue value={stat.value} />
              </span>
              <span className="text-xs text-muted-foreground">{stat.subtitle}</span>
            </div>

            {/* Label */}
            <p className="text-xs text-muted-foreground mb-2">{stat.label}</p>

            {/* Change indicator */}
            <div className="flex items-center gap-1">
              {stat.change === 0 ? (
                <span className="text-xs text-muted-foreground">{stat.changeLabel}</span>
              ) : (
                <>
                  {stat.change > 0 ? (
                    <TrendingUp className="h-3 w-3 text-green-400" />
                  ) : (
                    <TrendingDown className="h-3 w-3 text-red-400" />
                  )}
                  <span
                    className={cn(
                      'text-xs font-medium',
                      stat.change > 0 ? 'text-green-400' : 'text-red-400'
                    )}
                  >
                    {stat.change > 0 ? '+' : ''}
                    {stat.change.toFixed(1)}%
                  </span>
                  <span className="text-xs text-muted-foreground">{stat.changeLabel}</span>
                </>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}
