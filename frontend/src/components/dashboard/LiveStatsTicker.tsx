import { useMemo } from 'react'
import { useAppSelector } from '@/store/hooks'

export default function LiveStatsTicker() {
  const robots = useAppSelector((state) => state.robots.robots)
  const tasks = useAppSelector((state) => state.tasks.tasks)

  const metrics = useMemo(() => {
    const totalRobots = robots.length
    const activeRobots = robots.filter((r) => r.status === 'active').length
    const onlineRobots = robots.filter((r) => r.status !== 'offline').length
    const completedTasks = tasks.filter((t) => t.status === 'completed').length
    const activeTasks = tasks.filter(
      (t) => t.status === 'active' || t.status === 'in_progress'
    ).length
    const pendingTasks = tasks.filter((t) => t.status === 'pending').length
    const fleetUtilization =
      totalRobots > 0 ? Math.round((activeRobots / totalRobots) * 100) : 0

    const completedWithTime = tasks.filter(
      (t) => t.status === 'completed' && t.completedAt && t.createdAt
    )
    let avgTimeMin = 0
    if (completedWithTime.length > 0) {
      const totalMs = completedWithTime.reduce((sum, t) => {
        const start = new Date(t.createdAt).getTime()
        const end = new Date(t.completedAt!).getTime()
        return sum + (end - start)
      }, 0)
      avgTimeMin = parseFloat((totalMs / completedWithTime.length / 60000).toFixed(1))
    }

    const avgBattery =
      totalRobots > 0
        ? Math.round(robots.reduce((sum, r) => sum + r.battery, 0) / totalRobots)
        : 0

    return [
      `Tasks Completed: ${completedTasks}`,
      `Fleet Utilization: ${fleetUtilization}%`,
      avgTimeMin > 0 ? `Avg Time: ${avgTimeMin}m` : 'Avg Time: --',
      `Active Robots: ${activeRobots}/${totalRobots}`,
      `Online: ${onlineRobots}/${totalRobots}`,
      `Active Tasks: ${activeTasks}`,
      `Pending: ${pendingTasks}`,
      `Avg Battery: ${avgBattery}%`,
    ]
  }, [robots, tasks])

  const tickerContent = metrics.join('  \u2502  ')

  return (
    <div className="relative w-full overflow-hidden rounded-lg border border-border bg-card/60 backdrop-blur-sm">
      {/* Left fade */}
      <div className="pointer-events-none absolute left-0 top-0 bottom-0 z-10 w-12 bg-gradient-to-r from-card/90 to-transparent" />
      {/* Right fade */}
      <div className="pointer-events-none absolute right-0 top-0 bottom-0 z-10 w-12 bg-gradient-to-l from-card/90 to-transparent" />

      <div className="ticker-scroll flex whitespace-nowrap py-2 px-4">
        <span className="ticker-item inline-block text-xs font-medium text-muted-foreground tracking-wide">
          {tickerContent}
        </span>
        <span className="ticker-spacer inline-block w-16 shrink-0" aria-hidden="true" />
        <span className="ticker-item inline-block text-xs font-medium text-muted-foreground tracking-wide" aria-hidden="true">
          {tickerContent}
        </span>
        <span className="ticker-spacer inline-block w-16 shrink-0" aria-hidden="true" />
      </div>
    </div>
  )
}
