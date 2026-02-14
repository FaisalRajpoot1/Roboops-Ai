import { cn } from '@/lib/utils'
import { Inbox, RefreshCw } from 'lucide-react'
import type { ReactNode } from 'react'

interface EmptyStateProps {
  icon?: ReactNode
  title: string
  description?: string
  action?: ReactNode
  onRetry?: () => void
  className?: string
}

export default function EmptyState({
  icon,
  title,
  description,
  action,
  onRetry,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center py-12 text-center animate-fade-in',
        className
      )}
    >
      {/* Floating icon with subtle animation */}
      <div className="mb-4 text-muted-foreground animate-float">
        <div className="relative">
          {/* Background glow ring */}
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="h-16 w-16 rounded-full bg-primary/5 animate-live-pulse" />
          </div>
          <div className="relative">
            {icon || <Inbox className="h-12 w-12" />}
          </div>
        </div>
      </div>

      <h3 className="text-lg font-semibold text-foreground mb-1 animate-slide-up">
        {title}
      </h3>

      {description && (
        <p className="text-sm text-muted-foreground mb-4 max-w-md animate-slide-up" style={{ animationDelay: '50ms' }}>
          {description}
        </p>
      )}

      <div className="flex items-center gap-3 animate-slide-up" style={{ animationDelay: '100ms' }}>
        {onRetry && (
          <button
            onClick={onRetry}
            className={cn(
              'inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200',
              'bg-secondary text-foreground hover:bg-secondary/80 hover:scale-[1.02]',
              'border border-border'
            )}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        )}
        {action && <div>{action}</div>}
      </div>
    </div>
  )
}
