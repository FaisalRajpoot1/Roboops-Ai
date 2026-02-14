import { cn } from '@/lib/utils'
import { Battery, BatteryLow, BatteryMedium, BatteryFull, BatteryCharging } from 'lucide-react'

interface BatteryIndicatorProps {
  level: number
  isCharging?: boolean
  showLabel?: boolean
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

function getBatteryColor(level: number): string {
  if (level < 20) return 'text-red-500'
  if (level < 50) return 'text-yellow-500'
  return 'text-green-500'
}

function getBatteryBarColor(level: number): string {
  if (level < 20) return 'bg-red-500'
  if (level < 50) return 'bg-yellow-500'
  return 'bg-green-500'
}

function getBatteryIcon(level: number, isCharging: boolean) {
  if (isCharging) return BatteryCharging
  if (level < 20) return BatteryLow
  if (level < 50) return BatteryMedium
  if (level < 80) return Battery
  return BatteryFull
}

const sizeMap = {
  sm: { icon: 'h-4 w-4', text: 'text-xs', bar: 'h-1.5' },
  md: { icon: 'h-5 w-5', text: 'text-sm', bar: 'h-2' },
  lg: { icon: 'h-6 w-6', text: 'text-base', bar: 'h-2.5' },
}

export default function BatteryIndicator({
  level,
  isCharging = false,
  showLabel = true,
  size = 'md',
  className,
}: BatteryIndicatorProps) {
  const Icon = getBatteryIcon(level, isCharging)
  const color = getBatteryColor(level)
  const s = sizeMap[size]

  return (
    <div className={cn('flex items-center gap-2', className)}>
      <Icon className={cn(s.icon, color, 'battery-transition', isCharging && 'animate-pulse')} />
      <div className="flex-1 min-w-[60px]">
        <div className={cn('w-full rounded-full bg-secondary overflow-hidden', s.bar)}>
          <div
            className={cn(
              'rounded-full transition-all duration-700 ease-out progress-bar-shimmer',
              s.bar,
              getBatteryBarColor(level)
            )}
            style={{ width: `${Math.min(100, Math.max(0, level))}%` }}
          />
        </div>
      </div>
      {showLabel && (
        <span className={cn(s.text, 'font-medium tabular-nums battery-transition', color)}>
          {Math.round(level)}%
        </span>
      )}
    </div>
  )
}
