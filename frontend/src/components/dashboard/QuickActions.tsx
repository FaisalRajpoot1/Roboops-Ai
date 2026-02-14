import { cn } from '@/lib/utils'
import {
  Plus,
  OctagonX,
  PauseCircle,
  BatteryCharging,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

interface QuickAction {
  label: string
  icon: LucideIcon
  variant: 'primary' | 'danger' | 'warning' | 'info'
  prominent?: boolean
}

const actions: QuickAction[] = [
  {
    label: 'Create Task',
    icon: Plus,
    variant: 'primary',
    prominent: true,
  },
  {
    label: 'Emergency Stop',
    icon: OctagonX,
    variant: 'danger',
  },
  {
    label: 'Pause All',
    icon: PauseCircle,
    variant: 'warning',
  },
  {
    label: 'Charge All',
    icon: BatteryCharging,
    variant: 'info',
  },
]

const variantStyles: Record<string, string> = {
  primary:
    'bg-primary text-primary-foreground hover:bg-primary/90 shadow-lg shadow-primary/20',
  danger:
    'bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20 hover:border-red-500/40',
  warning:
    'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20 hover:bg-yellow-500/20 hover:border-yellow-500/40',
  info:
    'bg-blue-500/10 text-blue-400 border border-blue-500/20 hover:bg-blue-500/20 hover:border-blue-500/40',
}

export default function QuickActions() {
  return (
    <div className="flex items-center gap-2">
      {actions.map((action) => (
        <button
          key={action.label}
          className={cn(
            'inline-flex items-center gap-2 rounded-lg transition-all duration-200 font-medium hover:scale-[1.03]',
            variantStyles[action.variant],
            action.prominent
              ? 'px-4 py-2.5 text-sm'
              : 'px-3 py-2 text-xs'
          )}
        >
          <action.icon className={cn(action.prominent ? 'h-4.5 w-4.5' : 'h-3.5 w-3.5')} />
          <span className="hidden sm:inline">{action.label}</span>
        </button>
      ))}
    </div>
  )
}
