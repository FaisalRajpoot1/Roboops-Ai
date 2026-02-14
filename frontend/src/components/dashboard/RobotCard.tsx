import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { cn } from '@/lib/utils'
import StatusBadge from '@/components/common/StatusBadge'
import BatteryIndicator from '@/components/common/BatteryIndicator'
import RobotDetailModal from '@/components/robots/RobotDetailModal'
import { formatTimeAgo, formatSpeed } from '@/utils/formatting'
import { ROBOT_STATUS_COLORS } from '@/utils/constants'
import type { Robot } from '@/store/slices/robotsSlice'
import {
  MapPin,
  ClipboardList,
  Gauge,
  Square,
  Pause,
  BatteryCharging,
  Bot,
  Eye,
  ExternalLink,
} from 'lucide-react'

/** Map robot IDs to human-readable location strings */
const ROBOT_LOCATIONS: Record<string, string> = {
  'bot-01': 'Corridor B - Near Room 105',
  'bot-02': 'Nurse Station - Floor 2',
  'bot-03': 'Charging Station 1',
}

/** Map task IDs to human-readable task names */
const TASK_NAMES: Record<string, string> = {
  'task-001': 'Medication Delivery - Room 108',
}

interface RobotCardProps {
  robot: Robot
  onSendCommand?: (robotId: string, command: string) => Promise<any>
}

export default function RobotCard({ robot, onSendCommand }: RobotCardProps) {
  const navigate = useNavigate()
  const [showDetail, setShowDetail] = useState(false)
  const statusColor = ROBOT_STATUS_COLORS[robot.status] ?? '#6b7280'
  // Use location from backend if available, else fallback to static map
  const location = (robot as any).location || ROBOT_LOCATIONS[robot.id] || 'Unknown Location'
  const taskName = (robot as any).currentTaskName
    || (robot.currentTask ? (TASK_NAMES[robot.currentTask] ?? robot.currentTask) : null)

  const handleCommand = (command: string) => {
    if (onSendCommand) {
      onSendCommand(robot.id, command).catch(() => {
        // Error already logged in hook
      })
    }
  }

  const isActive = robot.status === 'active'

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-lg border border-border bg-card',
        'card-hover-lift hover:border-primary/30 animate-slide-up'
      )}
    >
      {/* Status accent line with glow for active robots */}
      <div
        className={cn(
          'absolute top-0 left-0 right-0 h-0.5 transition-all duration-500',
          isActive && 'h-[3px]'
        )}
        style={{
          backgroundColor: statusColor,
          boxShadow: isActive ? `0 0 8px ${statusColor}40, 0 0 16px ${statusColor}20` : 'none',
        }}
      />

      <div className="p-5">
        {/* Header: name, status */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div
              className={cn(
                'flex items-center justify-center h-10 w-10 rounded-lg transition-all duration-500',
                isActive && 'shadow-lg'
              )}
              style={{
                backgroundColor: `${statusColor}15`,
                boxShadow: isActive ? `0 0 12px ${statusColor}25` : 'none',
              }}
            >
              <Bot className="h-5 w-5 transition-colors duration-500" style={{ color: statusColor }} />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-foreground">{robot.name}</h3>
              <p className="text-xs text-muted-foreground font-mono">{robot.id}</p>
            </div>
          </div>
          <StatusBadge status={robot.status} />
        </div>

        {/* Battery */}
        <div className="mb-4">
          <BatteryIndicator
            level={robot.battery}
            isCharging={robot.status === 'charging'}
            size="sm"
          />
        </div>

        {/* Details grid */}
        <div className="space-y-2.5 mb-4">
          {/* Location */}
          <div className="flex items-center gap-2">
            <MapPin className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            <span className="text-xs text-muted-foreground truncate">{location}</span>
          </div>

          {/* Current task */}
          <div className="flex items-center gap-2">
            <ClipboardList className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            <span
              className={cn(
                'text-xs truncate',
                taskName ? 'text-foreground' : 'text-muted-foreground italic'
              )}
            >
              {taskName ?? 'No active task'}
            </span>
          </div>

          {/* Speed */}
          <div className="flex items-center gap-2">
            <Gauge className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            <span className="text-xs text-muted-foreground">
              {formatSpeed(robot.speed)}
            </span>
          </div>
        </div>

        {/* Last seen */}
        <p className="text-[10px] text-muted-foreground mb-4">
          Last seen {formatTimeAgo(robot.lastSeen)}
        </p>

        {/* Quick actions */}
        <div className="flex items-center gap-2 pt-3 border-t border-border">
          <button
            onClick={() => handleCommand('stop')}
            className={cn(
              'flex items-center justify-center h-8 w-8 rounded-md',
              'bg-red-500/10 text-red-400 border border-red-500/20',
              'hover:bg-red-500/20 hover:border-red-500/40 hover:scale-110 transition-all duration-150',
              'disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:scale-100'
            )}
            title="Emergency Stop"
            disabled={robot.status === 'charging' || robot.status === 'idle'}
          >
            <Square className="h-3.5 w-3.5" />
          </button>

          <button
            onClick={() => handleCommand('pause')}
            className={cn(
              'flex items-center justify-center h-8 w-8 rounded-md',
              'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20',
              'hover:bg-yellow-500/20 hover:border-yellow-500/40 hover:scale-110 transition-all duration-150',
              'disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:scale-100'
            )}
            title="Pause Robot"
            disabled={robot.status !== 'active'}
          >
            <Pause className="h-3.5 w-3.5" />
          </button>

          <button
            onClick={() => handleCommand('return_to_charge')}
            className={cn(
              'flex items-center justify-center h-8 w-8 rounded-md',
              'bg-blue-500/10 text-blue-400 border border-blue-500/20',
              'hover:bg-blue-500/20 hover:border-blue-500/40 hover:scale-110 transition-all duration-150',
              'disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:scale-100'
            )}
            title="Send to Charge"
            disabled={robot.status === 'charging'}
          >
            <BatteryCharging className="h-3.5 w-3.5" />
          </button>

          <div className="flex-1" />

          {/* View Details button */}
          <button
            onClick={() => setShowDetail(true)}
            className={cn(
              'flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium',
              'bg-primary/10 text-primary border border-primary/20',
              'hover:bg-primary/20 hover:border-primary/40 transition-all duration-150'
            )}
          >
            <Eye className="h-3 w-3" />
            Details
          </button>

          {/* Full page detail link */}
          <button
            onClick={() => navigate(`/robots/${robot.id}`)}
            className={cn(
              'flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium',
              'bg-secondary text-muted-foreground border border-border',
              'hover:text-foreground hover:border-primary/30 transition-all duration-150'
            )}
            title="Open full detail page"
          >
            <ExternalLink className="h-3 w-3" />
          </button>

          {/* Status dot with glow for active */}
          <span
            className={cn(
              'inline-block h-2 w-2 rounded-full',
              isActive ? 'animate-glow' : 'animate-pulse'
            )}
            style={{ backgroundColor: statusColor, color: statusColor }}
            title={`Status: ${robot.status}`}
          />
        </div>
      </div>

      {/* Robot Detail Modal */}
      <RobotDetailModal
        robot={robot}
        isOpen={showDetail}
        onClose={() => setShowDetail(false)}
      />
    </div>
  )
}
