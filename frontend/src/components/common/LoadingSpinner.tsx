import { cn } from '@/lib/utils'
import { Bot } from 'lucide-react'

interface LoadingSpinnerProps {
  size?: 'sm' | 'md' | 'lg'
  className?: string
  label?: string
  variant?: 'spinner' | 'dots' | 'robot'
}

const sizeMap = {
  sm: { container: 'h-4 w-4', border: 'border-2', icon: 'h-3 w-3', dots: 'h-1.5 w-1.5', ring: 'h-6 w-6' },
  md: { container: 'h-8 w-8', border: 'border-2', icon: 'h-5 w-5', dots: 'h-2 w-2', ring: 'h-10 w-10' },
  lg: { container: 'h-12 w-12', border: 'border-3', icon: 'h-7 w-7', dots: 'h-2.5 w-2.5', ring: 'h-16 w-16' },
}

export default function LoadingSpinner({
  size = 'md',
  className,
  label,
  variant = 'robot',
}: LoadingSpinnerProps) {
  const s = sizeMap[size]

  if (variant === 'dots') {
    return (
      <div className={cn('flex flex-col items-center justify-center gap-3', className)}>
        <div className="flex items-center gap-1.5">
          <div className={cn('rounded-full bg-primary animate-dot-pulse', s.dots)} />
          <div className={cn('rounded-full bg-primary animate-dot-pulse-delay-1', s.dots)} />
          <div className={cn('rounded-full bg-primary animate-dot-pulse-delay-2', s.dots)} />
        </div>
        {label && (
          <span className="text-sm text-muted-foreground animate-fade-in">{label}</span>
        )}
      </div>
    )
  }

  if (variant === 'robot') {
    return (
      <div className={cn('flex flex-col items-center justify-center gap-3', className)}>
        <div className="relative">
          {/* Outer spinning ring */}
          <div
            className={cn(
              'rounded-full border-2 border-primary/20 border-t-primary animate-spin',
              s.ring
            )}
          />
          {/* Center robot icon */}
          <div className="absolute inset-0 flex items-center justify-center">
            <Bot className={cn('text-primary animate-pulse', size === 'sm' ? 'h-3 w-3' : size === 'md' ? 'h-4 w-4' : 'h-6 w-6')} />
          </div>
        </div>
        {label && (
          <span className="text-sm text-muted-foreground animate-fade-in">{label}</span>
        )}
      </div>
    )
  }

  // Default spinner variant
  return (
    <div className={cn('flex flex-col items-center justify-center gap-3', className)}>
      <div
        className={cn(
          'animate-spin rounded-full border-primary border-t-transparent',
          s.container,
          s.border
        )}
      />
      {label && (
        <span className="text-sm text-muted-foreground animate-fade-in">{label}</span>
      )}
    </div>
  )
}

/** Skeleton card placeholder for loading states */
export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'rounded-lg border border-border bg-card p-5 space-y-4',
        className
      )}
    >
      {/* Header skeleton */}
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-lg animate-skeleton" />
        <div className="space-y-2 flex-1">
          <div className="h-3.5 w-24 animate-skeleton" />
          <div className="h-2.5 w-16 animate-skeleton" />
        </div>
        <div className="h-6 w-16 rounded-full animate-skeleton" />
      </div>

      {/* Battery bar skeleton */}
      <div className="flex items-center gap-2">
        <div className="h-4 w-4 animate-skeleton rounded" />
        <div className="flex-1 h-2 animate-skeleton" />
        <div className="h-3 w-8 animate-skeleton" />
      </div>

      {/* Detail lines skeleton */}
      <div className="space-y-2.5">
        <div className="h-3 w-3/4 animate-skeleton" />
        <div className="h-3 w-2/3 animate-skeleton" />
        <div className="h-3 w-1/2 animate-skeleton" />
      </div>

      {/* Footer skeleton */}
      <div className="pt-3 border-t border-border flex items-center gap-2">
        <div className="h-8 w-8 rounded-md animate-skeleton" />
        <div className="h-8 w-8 rounded-md animate-skeleton" />
        <div className="h-8 w-8 rounded-md animate-skeleton" />
      </div>
    </div>
  )
}

/** Skeleton row for list/table loading states */
export function SkeletonRow({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center gap-3 px-4 py-3', className)}>
      <div className="h-8 w-8 rounded-md animate-skeleton shrink-0" />
      <div className="space-y-1.5 flex-1">
        <div className="h-3 w-32 animate-skeleton" />
        <div className="h-2.5 w-48 animate-skeleton" />
      </div>
      <div className="h-4 w-16 animate-skeleton rounded-full" />
    </div>
  )
}

/** Full-page skeleton for dashboard loading */
export function DashboardSkeleton() {
  return (
    <div className="space-y-6 animate-fade-in">
      {/* Stat cards row */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="rounded-lg border border-border bg-card p-4 space-y-3">
            <div className="h-9 w-9 rounded-lg animate-skeleton" />
            <div className="h-6 w-12 animate-skeleton" />
            <div className="h-3 w-20 animate-skeleton" />
            <div className="h-2.5 w-16 animate-skeleton" />
          </div>
        ))}
      </div>

      {/* Map + sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 h-[480px] rounded-lg animate-skeleton" />
        <div className="space-y-6">
          <div className="h-[200px] rounded-lg animate-skeleton" />
          <div className="h-[200px] rounded-lg animate-skeleton" />
        </div>
      </div>

      {/* Robot cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {Array.from({ length: 3 }).map((_, i) => (
          <SkeletonCard key={i} />
        ))}
      </div>
    </div>
  )
}

/** Skeleton for tasks page */
export function TasksSkeleton() {
  return (
    <div className="space-y-4 animate-fade-in">
      <div className="h-12 w-full rounded-lg animate-skeleton" />
      <div className="rounded-lg border border-border bg-card divide-y divide-border">
        {Array.from({ length: 5 }).map((_, i) => (
          <SkeletonRow key={i} />
        ))}
      </div>
    </div>
  )
}

/** Skeleton for analytics page */
export function AnalyticsSkeleton() {
  return (
    <div className="space-y-6 animate-fade-in">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-lg border border-border bg-card p-4 space-y-3">
            <div className="h-7 w-7 rounded-md animate-skeleton" />
            <div className="h-5 w-16 animate-skeleton" />
            <div className="h-3 w-24 animate-skeleton" />
          </div>
        ))}
      </div>
      <div className="h-[300px] rounded-lg animate-skeleton" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="h-[250px] rounded-lg animate-skeleton" />
        <div className="h-[250px] rounded-lg animate-skeleton" />
      </div>
    </div>
  )
}
