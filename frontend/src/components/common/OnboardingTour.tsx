import { useState, useEffect, useCallback, useRef } from 'react'
import { ChevronLeft, ChevronRight, X, Bot, Map, Command, ShieldAlert, Layout, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'

const TOUR_STORAGE_KEY = 'roboops_tour_completed'

interface TourStep {
  title: string
  description: string
  targetSelector: string | null
  icon: typeof Bot
  position: 'center' | 'right' | 'bottom' | 'left'
}

const tourSteps: TourStep[] = [
  {
    title: 'Welcome to RoboOps AI!',
    description:
      "Let's take a quick tour of the platform. You'll learn how to manage your robot fleet, monitor operations, and use AI-powered features.",
    targetSelector: null,
    icon: Bot,
    position: 'center',
  },
  {
    title: 'Navigation Sidebar',
    description:
      'Navigate between Dashboard, Tasks, Analytics, Alerts, and more. The sidebar is your main navigation hub.',
    targetSelector: 'aside',
    icon: Layout,
    position: 'right',
  },
  {
    title: '3D Hospital Map',
    description:
      'Monitor your robot fleet in real-time on the interactive 3D hospital map. Track positions, routes, and status at a glance.',
    targetSelector: '[data-tour="livemap"]',
    icon: Map,
    position: 'bottom',
  },
  {
    title: 'AI Command Bar',
    description:
      'Press Ctrl+K (or Cmd+K) to open the AI Command Bar. Use natural language to create tasks, query status, or control robots.',
    targetSelector: '[title="Command Bar (Ctrl+K)"]',
    icon: Command,
    position: 'bottom',
  },
  {
    title: 'Emergency Mode',
    description:
      'Use the Code Blue button for emergency situations. It pauses non-urgent tasks and dispatches idle robots to the Emergency Ward.',
    targetSelector: '[title*="Emergency"]',
    icon: ShieldAlert,
    position: 'bottom',
  },
  {
    title: "You're All Set!",
    description:
      "Start managing your fleet! You can restart this tour anytime from the Settings page. Explore the dashboard and let AI assist your operations.",
    targetSelector: null,
    icon: Sparkles,
    position: 'center',
  },
]

export default function OnboardingTour() {
  const [active, setActive] = useState(false)
  const [step, setStep] = useState(0)
  const [spotlightRect, setSpotlightRect] = useState<DOMRect | null>(null)
  const overlayRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const completed = localStorage.getItem(TOUR_STORAGE_KEY)
    if (!completed) {
      // Small delay so the DOM is fully rendered
      const timer = setTimeout(() => setActive(true), 1000)
      return () => clearTimeout(timer)
    }
  }, [])

  // Listen for restart event from Settings
  useEffect(() => {
    const handler = () => {
      setStep(0)
      setActive(true)
    }
    window.addEventListener('roboops_restart_tour', handler)
    return () => window.removeEventListener('roboops_restart_tour', handler)
  }, [])

  // Calculate spotlight position
  useEffect(() => {
    if (!active) return

    const currentStep = tourSteps[step]
    if (!currentStep.targetSelector) {
      setSpotlightRect(null)
      return
    }

    const el = document.querySelector(currentStep.targetSelector)
    if (el) {
      const rect = el.getBoundingClientRect()
      setSpotlightRect(rect)
    } else {
      setSpotlightRect(null)
    }
  }, [active, step])

  const handleNext = useCallback(() => {
    if (step < tourSteps.length - 1) {
      setStep((s) => s + 1)
    } else {
      // Complete tour
      localStorage.setItem(TOUR_STORAGE_KEY, 'true')
      setActive(false)
    }
  }, [step])

  const handlePrev = useCallback(() => {
    if (step > 0) setStep((s) => s - 1)
  }, [step])

  const handleSkip = useCallback(() => {
    localStorage.setItem(TOUR_STORAGE_KEY, 'true')
    setActive(false)
  }, [])

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleSkip()
      if (e.key === 'ArrowRight' || e.key === 'Enter') handleNext()
      if (e.key === 'ArrowLeft') handlePrev()
    },
    [handleSkip, handleNext, handlePrev]
  )

  useEffect(() => {
    if (active) {
      document.addEventListener('keydown', handleKeyDown)
      return () => document.removeEventListener('keydown', handleKeyDown)
    }
  }, [active, handleKeyDown])

  if (!active) return null

  const currentStep = tourSteps[step]
  const Icon = currentStep.icon
  const isCenter = !spotlightRect || currentStep.position === 'center'

  // Calculate tooltip position
  let tooltipStyle: React.CSSProperties = {}
  if (!isCenter && spotlightRect) {
    const padding = 12
    switch (currentStep.position) {
      case 'right':
        tooltipStyle = {
          top: spotlightRect.top + spotlightRect.height / 2,
          left: spotlightRect.right + padding + 16,
          transform: 'translateY(-50%)',
        }
        break
      case 'bottom':
        tooltipStyle = {
          top: spotlightRect.bottom + padding + 8,
          left: spotlightRect.left + spotlightRect.width / 2,
          transform: 'translateX(-50%)',
        }
        break
      case 'left':
        tooltipStyle = {
          top: spotlightRect.top + spotlightRect.height / 2,
          right: window.innerWidth - spotlightRect.left + padding + 16,
          transform: 'translateY(-50%)',
        }
        break
    }
  }

  return (
    <div ref={overlayRef} className="fixed inset-0 z-[200]">
      {/* Dark overlay with spotlight cutout */}
      <svg className="absolute inset-0 w-full h-full" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <mask id="tour-spotlight-mask">
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {spotlightRect && (
              <rect
                x={spotlightRect.left - 8}
                y={spotlightRect.top - 8}
                width={spotlightRect.width + 16}
                height={spotlightRect.height + 16}
                rx="12"
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(0,0,0,0.75)"
          mask="url(#tour-spotlight-mask)"
        />
      </svg>

      {/* Spotlight border glow */}
      {spotlightRect && (
        <div
          className="absolute rounded-xl border-2 border-primary/60 shadow-lg shadow-primary/20 animate-pulse pointer-events-none"
          style={{
            top: spotlightRect.top - 8,
            left: spotlightRect.left - 8,
            width: spotlightRect.width + 16,
            height: spotlightRect.height + 16,
          }}
        />
      )}

      {/* Tooltip card */}
      <div
        className={cn(
          'absolute z-10 w-[360px] max-w-[90vw]',
          isCenter && 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2'
        )}
        style={!isCenter ? tooltipStyle : undefined}
      >
        <div className="bg-card border border-border rounded-xl shadow-2xl p-5 animate-scale-in">
          {/* Icon + Title */}
          <div className="flex items-center gap-3 mb-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/15">
              <Icon className="h-5 w-5 text-primary" />
            </div>
            <h3 className="text-base font-semibold text-foreground">{currentStep.title}</h3>
          </div>

          {/* Description */}
          <p className="text-sm text-muted-foreground leading-relaxed mb-4">
            {currentStep.description}
          </p>

          {/* Step dots */}
          <div className="flex items-center justify-center gap-1.5 mb-4">
            {tourSteps.map((_, i) => (
              <button
                key={i}
                onClick={() => setStep(i)}
                className={cn(
                  'h-2 rounded-full transition-all duration-300',
                  i === step ? 'w-6 bg-primary' : 'w-2 bg-muted-foreground/30 hover:bg-muted-foreground/50'
                )}
              />
            ))}
          </div>

          {/* Navigation buttons */}
          <div className="flex items-center justify-between">
            <button
              onClick={handleSkip}
              className="text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              Skip tour
            </button>
            <div className="flex items-center gap-2">
              {step > 0 && (
                <button
                  onClick={handlePrev}
                  className="flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors border border-border"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Back
                </button>
              )}
              <button
                onClick={handleNext}
                className="flex items-center gap-1 rounded-lg px-4 py-1.5 text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
              >
                {step === tourSteps.length - 1 ? 'Get Started' : 'Next'}
                {step < tourSteps.length - 1 && <ChevronRight className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          {/* Step counter */}
          <p className="text-center text-[10px] text-muted-foreground mt-3">
            Step {step + 1} of {tourSteps.length}
          </p>
        </div>
      </div>

      {/* Skip button (always visible in corner) */}
      <button
        onClick={handleSkip}
        className="absolute top-4 right-4 rounded-lg p-2 text-muted-foreground hover:bg-card hover:text-foreground transition-colors border border-border/50 bg-card/50 backdrop-blur-sm"
        title="Skip tour"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}
