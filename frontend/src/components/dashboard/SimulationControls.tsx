import { useState, useEffect, useCallback, useRef } from 'react'
import {
  Play,
  Pause,
  FastForward,
  RotateCcw,
  AlertTriangle,
  Gauge,
  Loader2,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import api from '@/services/api'

interface SimulationStatus {
  isRunning: boolean
  isPaused: boolean
  speed: number
  tickCount: number
  startedAt: string
  uptimeSeconds: number
  robotCount: number
  activeTaskCount: number
}

const SPEED_OPTIONS = [1, 2, 5, 10] as const

export default function SimulationControls() {
  const [status, setStatus] = useState<SimulationStatus | null>(null)
  const [loading, setLoading] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const fetchStatus = useCallback(async () => {
    try {
      const res = await api.get('/simulation/status')
      if (res.data?.success) {
        setStatus(res.data.data)
      }
    } catch {
      // Silently fail on poll - status will update on next poll
    }
  }, [])

  // Poll status every 3 seconds
  useEffect(() => {
    fetchStatus()
    pollRef.current = setInterval(fetchStatus, 3000)
    return () => {
      if (pollRef.current) clearInterval(pollRef.current)
    }
  }, [fetchStatus])

  const handleAction = useCallback(
    async (action: string, body?: Record<string, unknown>) => {
      setLoading(action)
      setError(null)
      try {
        const method = action === 'status' ? 'get' : 'post'
        const res = await api[method](`/simulation/${action}`, body)
        if (res.data?.success) {
          setStatus(res.data.data)
        }
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Action failed'
        setError(msg)
        setTimeout(() => setError(null), 3000)
      } finally {
        setLoading(null)
      }
    },
    []
  )

  const handlePauseResume = useCallback(() => {
    if (!status) return
    if (status.isPaused) {
      handleAction('resume')
    } else {
      handleAction('pause')
    }
  }, [status, handleAction])

  const handleSetSpeed = useCallback(
    (speed: number) => {
      handleAction('speed', { speed })
    },
    [handleAction]
  )

  const handleReset = useCallback(() => {
    handleAction('reset')
  }, [handleAction])

  const handleTriggerFailure = useCallback(() => {
    handleAction('trigger-failure')
  }, [handleAction])

  const formatUptime = (seconds: number): string => {
    const hrs = Math.floor(seconds / 3600)
    const mins = Math.floor((seconds % 3600) / 60)
    const secs = seconds % 60
    if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`
    if (mins > 0) return `${mins}m ${secs}s`
    return `${secs}s`
  }

  const isPaused = status?.isPaused ?? false
  const isRunning = status?.isRunning ?? false
  const currentSpeed = status?.speed ?? 1

  return (
    <div className="rounded-lg border border-border bg-card p-3 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        {/* Left: Status info */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Gauge className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm font-semibold text-foreground">
              Simulation
            </span>
          </div>

          {/* Running status badge */}
          <span
            className={cn(
              'flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium uppercase tracking-wider border',
              isRunning && !isPaused
                ? 'bg-green-500/10 border-green-500/20 text-green-400'
                : isPaused
                  ? 'bg-yellow-500/10 border-yellow-500/20 text-yellow-400'
                  : 'bg-gray-500/10 border-gray-500/20 text-gray-400'
            )}
          >
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                isRunning && !isPaused
                  ? 'bg-green-500 animate-live-pulse'
                  : isPaused
                    ? 'bg-yellow-500'
                    : 'bg-gray-500'
              )}
            />
            {isRunning && !isPaused
              ? 'Running'
              : isPaused
                ? 'Paused'
                : 'Stopped'}
          </span>

          {/* Speed badge */}
          <span className="text-[10px] font-mono text-muted-foreground bg-secondary/50 px-1.5 py-0.5 rounded">
            {currentSpeed}x
          </span>

          {/* Uptime */}
          {status && (
            <span className="hidden md:inline text-[10px] font-mono text-muted-foreground bg-secondary/50 px-1.5 py-0.5 rounded">
              Uptime: {formatUptime(status.uptimeSeconds)}
            </span>
          )}

          {/* Tick count */}
          {status && (
            <span className="hidden lg:inline text-[10px] font-mono text-muted-foreground bg-secondary/50 px-1.5 py-0.5 rounded">
              Tick #{status.tickCount}
            </span>
          )}
        </div>

        {/* Right: Control buttons */}
        <div className="flex items-center gap-1.5">
          {/* Play/Pause button */}
          <button
            onClick={handlePauseResume}
            disabled={loading !== null || !isRunning}
            className={cn(
              'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all border',
              isPaused
                ? 'bg-green-500/10 border-green-500/30 text-green-400 hover:bg-green-500/20'
                : 'bg-yellow-500/10 border-yellow-500/30 text-yellow-400 hover:bg-yellow-500/20',
              (loading !== null || !isRunning) && 'opacity-50 cursor-not-allowed'
            )}
            title={isPaused ? 'Resume simulation' : 'Pause simulation'}
          >
            {loading === 'pause' || loading === 'resume' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : isPaused ? (
              <Play className="h-3.5 w-3.5" />
            ) : (
              <Pause className="h-3.5 w-3.5" />
            )}
            {isPaused ? 'Resume' : 'Pause'}
          </button>

          {/* Speed controls */}
          <div className="flex items-center gap-0.5 px-1 py-0.5 rounded-md bg-secondary/30 border border-border">
            <FastForward className="h-3 w-3 text-muted-foreground mr-1" />
            {SPEED_OPTIONS.map((speed) => (
              <button
                key={speed}
                onClick={() => handleSetSpeed(speed)}
                disabled={loading !== null}
                className={cn(
                  'px-2 py-1 rounded text-[10px] font-mono font-bold transition-all',
                  currentSpeed === speed
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground hover:bg-secondary',
                  loading !== null && 'opacity-50 cursor-not-allowed'
                )}
                title={`Set speed to ${speed}x`}
              >
                {speed}x
              </button>
            ))}
          </div>

          {/* Reset button */}
          <button
            onClick={handleReset}
            disabled={loading !== null}
            className={cn(
              'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all',
              'bg-secondary/80 border border-border text-muted-foreground hover:text-foreground hover:bg-secondary',
              loading !== null && 'opacity-50 cursor-not-allowed'
            )}
            title="Reset simulation to initial state"
          >
            {loading === 'reset' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RotateCcw className="h-3.5 w-3.5" />
            )}
            Reset
          </button>

          {/* Trigger Failure button */}
          <button
            onClick={handleTriggerFailure}
            disabled={loading !== null}
            className={cn(
              'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all',
              'bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500/20',
              loading !== null && 'opacity-50 cursor-not-allowed'
            )}
            title="Inject a failure into a random robot"
          >
            {loading === 'trigger-failure' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5" />
            )}
            Inject Failure
          </button>
        </div>
      </div>

      {/* Error message */}
      {error && (
        <div className="mt-2 px-3 py-1.5 rounded-md bg-red-500/10 border border-red-500/20 text-red-400 text-xs">
          {error}
        </div>
      )}
    </div>
  )
}
