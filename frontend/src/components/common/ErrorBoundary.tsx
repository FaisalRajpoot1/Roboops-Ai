import { Component, type ReactNode, type ErrorInfo } from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'

interface Props {
  children: ReactNode
  fallback?: ReactNode
}

interface State {
  hasError: boolean
  error: Error | null
}

export default class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info)
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback

      return (
        <div className="flex flex-col items-center justify-center p-8 text-center animate-fade-in">
          {/* Animated error icon */}
          <div className="relative mb-6">
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="h-20 w-20 rounded-full bg-destructive/5 animate-live-pulse" />
            </div>
            <div className="relative animate-float">
              <AlertTriangle className="h-12 w-12 text-destructive" />
            </div>
          </div>

          <h3 className="text-lg font-semibold text-foreground mb-2 animate-slide-up">
            Something went wrong
          </h3>
          <p className="text-sm text-muted-foreground mb-2 max-w-md animate-slide-up" style={{ animationDelay: '50ms' }}>
            {this.state.error?.message || 'An unexpected error occurred'}
          </p>
          <p className="text-xs text-muted-foreground/60 mb-6 animate-slide-up" style={{ animationDelay: '100ms' }}>
            Try refreshing the page or click the button below to recover.
          </p>
          <button
            onClick={() => this.setState({ hasError: false, error: null })}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:bg-primary/90 transition-all duration-200 hover:scale-[1.02] shadow-sm shadow-primary/20 animate-slide-up"
            style={{ animationDelay: '150ms' }}
          >
            <RefreshCw className="h-4 w-4" />
            Try Again
          </button>
        </div>
      )
    }

    return this.props.children
  }
}
