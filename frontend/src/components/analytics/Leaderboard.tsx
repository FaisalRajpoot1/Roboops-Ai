import { useState, useEffect } from 'react'
import { Trophy, Medal, TrendingUp, Zap, Battery, CheckCircle2, Clock } from 'lucide-react'
import { cn } from '@/lib/utils'
import api from '@/services/api'

interface LeaderboardEntry {
  rank: number
  robotId: string
  robotName: string
  score: number
  tasksCompleted: number
  successRate: number
  avgTime: number
  batteryEfficiency: number
  status: string
}

const MEDAL_COLORS = ['text-yellow-400', 'text-gray-300', 'text-amber-600']
const MEDAL_BG = ['bg-yellow-400/10 border-yellow-400/30', 'bg-gray-300/10 border-gray-300/30', 'bg-amber-600/10 border-amber-600/30']

export default function Leaderboard() {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([])
  const [loading, setLoading] = useState(true)

  const fetchLeaderboard = async () => {
    try {
      const res = await api.get('/analytics/leaderboard')
      const data = res.data?.data ?? res.data
      if (Array.isArray(data)) setEntries(data)
    } catch (err) {
      console.error('Failed to fetch leaderboard:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchLeaderboard()
    const interval = setInterval(fetchLeaderboard, 10000)
    return () => clearInterval(interval)
  }, [])

  const statusColors: Record<string, string> = {
    active: 'text-green-400',
    idle: 'text-yellow-400',
    charging: 'text-blue-400',
    error: 'text-red-400',
    offline: 'text-gray-400',
  }

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="mb-4 flex items-center gap-2">
        <Trophy className="h-5 w-5 text-yellow-400" />
        <h3 className="text-base font-semibold text-foreground">Fleet Leaderboard</h3>
        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">Live</span>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-8">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      ) : (
        <div className="space-y-2">
          {entries.map((entry) => (
            <div
              key={entry.robotId}
              className={cn(
                'flex items-center gap-3 rounded-lg border p-3 transition-all duration-300',
                entry.rank <= 3 ? MEDAL_BG[entry.rank - 1] : 'border-border bg-secondary/30'
              )}
            >
              {/* Rank */}
              <div className="flex h-8 w-8 shrink-0 items-center justify-center">
                {entry.rank <= 3 ? (
                  <Medal className={cn('h-6 w-6', MEDAL_COLORS[entry.rank - 1])} />
                ) : (
                  <span className="text-sm font-bold text-muted-foreground">#{entry.rank}</span>
                )}
              </div>

              {/* Robot name + status */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-foreground">{entry.robotName}</span>
                  <span className={cn('text-[10px] font-medium uppercase', statusColors[entry.status] || 'text-gray-400')}>
                    {entry.status}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5">
                  <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                    <CheckCircle2 className="h-3 w-3" />{entry.tasksCompleted} tasks
                  </span>
                  <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                    <TrendingUp className="h-3 w-3" />{entry.successRate}%
                  </span>
                  <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                    <Clock className="h-3 w-3" />{entry.avgTime}m avg
                  </span>
                  <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                    <Battery className="h-3 w-3" />{entry.batteryEfficiency}%
                  </span>
                </div>
              </div>

              {/* Score bar */}
              <div className="w-24 shrink-0">
                <div className="flex items-center justify-between mb-0.5">
                  <span className="text-xs font-bold text-foreground">{entry.score}</span>
                  <Zap className="h-3 w-3 text-primary" />
                </div>
                <div className="h-1.5 rounded-full bg-secondary">
                  <div
                    className="h-full rounded-full bg-primary transition-all duration-500"
                    style={{ width: `${entry.score}%` }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
