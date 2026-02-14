import { useState } from 'react'
import { cn } from '@/lib/utils'
import { showToast } from '@/components/common/Toast'
import api from '@/services/api'
import { useAppDispatch } from '@/store/hooks'
import { updateRobot } from '@/store/slices/robotsSlice'
import type { Robot } from '@/store/slices/robotsSlice'
import {
  Play,
  Square,
  Pause,
  RotateCcw,
  BatteryCharging,
  OctagonX,
  Loader2,
} from 'lucide-react'

interface RobotControlsProps {
  robot: Robot
  onCommandSuccess?: () => void
  compact?: boolean
}

interface CommandButton {
  command: string
  label: string
  icon: typeof Play
  color: string
  hoverColor: string
  borderColor: string
  disabledWhen: (status: Robot['status']) => boolean
  confirm?: boolean
}

const commands: CommandButton[] = [
  {
    command: 'start',
    label: 'Start',
    icon: Play,
    color: 'bg-green-500/10 text-green-400',
    hoverColor: 'hover:bg-green-500/20 hover:border-green-500/40',
    borderColor: 'border-green-500/20',
    disabledWhen: (s) => s === 'active' || s === 'offline',
  },
  {
    command: 'stop',
    label: 'Stop',
    icon: Square,
    color: 'bg-orange-500/10 text-orange-400',
    hoverColor: 'hover:bg-orange-500/20 hover:border-orange-500/40',
    borderColor: 'border-orange-500/20',
    disabledWhen: (s) => s === 'idle' || s === 'offline' || s === 'charging',
  },
  {
    command: 'pause',
    label: 'Pause',
    icon: Pause,
    color: 'bg-yellow-500/10 text-yellow-400',
    hoverColor: 'hover:bg-yellow-500/20 hover:border-yellow-500/40',
    borderColor: 'border-yellow-500/20',
    disabledWhen: (s) => s !== 'active',
  },
  {
    command: 'resume',
    label: 'Resume',
    icon: RotateCcw,
    color: 'bg-blue-500/10 text-blue-400',
    hoverColor: 'hover:bg-blue-500/20 hover:border-blue-500/40',
    borderColor: 'border-blue-500/20',
    disabledWhen: (s) => s !== 'idle' && s !== 'error',
  },
  {
    command: 'return_to_charge',
    label: 'Send to Charge',
    icon: BatteryCharging,
    color: 'bg-cyan-500/10 text-cyan-400',
    hoverColor: 'hover:bg-cyan-500/20 hover:border-cyan-500/40',
    borderColor: 'border-cyan-500/20',
    disabledWhen: (s) => s === 'charging' || s === 'offline',
  },
  {
    command: 'emergency_stop',
    label: 'Emergency Stop',
    icon: OctagonX,
    color: 'bg-red-500/10 text-red-400',
    hoverColor: 'hover:bg-red-500/20 hover:border-red-500/40',
    borderColor: 'border-red-500/20',
    disabledWhen: (s) => s === 'offline',
    confirm: true,
  },
]

export default function RobotControls({ robot, onCommandSuccess, compact = false }: RobotControlsProps) {
  const [loadingCommand, setLoadingCommand] = useState<string | null>(null)
  const dispatch = useAppDispatch()

  const handleCommand = async (command: string, needsConfirm?: boolean) => {
    if (needsConfirm) {
      const confirmed = window.confirm(
        `Are you sure you want to send "${command.replace(/_/g, ' ')}" to ${robot.name}?`
      )
      if (!confirmed) return
    }

    setLoadingCommand(command)
    try {
      const response = await api.post(`/robots/${robot.id}/command`, { command })
      const updated = response.data?.data ?? response.data
      if (updated) {
        dispatch(updateRobot(updated))
      }
      showToast('success', `Command "${command.replace(/_/g, ' ')}" sent to ${robot.name}`)
      onCommandSuccess?.()
    } catch (err: any) {
      const message = err?.response?.data?.message || err?.message || 'Command failed'
      showToast('error', `Failed: ${message}`)
    } finally {
      setLoadingCommand(null)
    }
  }

  if (compact) {
    return (
      <div className="flex items-center gap-2 flex-wrap">
        {commands.map((cmd) => {
          const Icon = cmd.icon
          const isLoading = loadingCommand === cmd.command
          const isDisabled = cmd.disabledWhen(robot.status) || loadingCommand !== null
          return (
            <button
              key={cmd.command}
              onClick={() => handleCommand(cmd.command, cmd.confirm)}
              disabled={isDisabled}
              className={cn(
                'flex items-center justify-center h-8 w-8 rounded-md border transition-all duration-150',
                cmd.color,
                cmd.borderColor,
                cmd.hoverColor,
                'hover:scale-110',
                'disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:scale-100'
              )}
              title={cmd.label}
            >
              {isLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Icon className="h-3.5 w-3.5" />
              )}
            </button>
          )
        })}
      </div>
    )
  }

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
      {commands.map((cmd) => {
        const Icon = cmd.icon
        const isLoading = loadingCommand === cmd.command
        const isDisabled = cmd.disabledWhen(robot.status) || loadingCommand !== null
        return (
          <button
            key={cmd.command}
            onClick={() => handleCommand(cmd.command, cmd.confirm)}
            disabled={isDisabled}
            className={cn(
              'flex items-center gap-2 px-3 py-2.5 rounded-lg border transition-all duration-200',
              cmd.color,
              cmd.borderColor,
              cmd.hoverColor,
              'hover:scale-[1.02]',
              'disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:scale-100',
              cmd.command === 'emergency_stop' && 'col-span-2 sm:col-span-3 justify-center font-semibold'
            )}
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Icon className="h-4 w-4" />
            )}
            <span className="text-sm">{cmd.label}</span>
          </button>
        )
      })}
    </div>
  )
}
