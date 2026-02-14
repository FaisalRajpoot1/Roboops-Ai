import { useState, useEffect, useRef, useCallback } from 'react'
import { Accessibility, X } from 'lucide-react'
import { cn } from '@/lib/utils'

interface AccessibilitySettings {
  highContrast: boolean
  largeText: boolean
  reduceMotion: boolean
  focusIndicators: boolean
}

const STORAGE_KEY = 'roboops_accessibility'

const DEFAULT_SETTINGS: AccessibilitySettings = {
  highContrast: false,
  largeText: false,
  reduceMotion: false,
  focusIndicators: false,
}

function loadSettings(): AccessibilitySettings {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored) {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(stored) }
    }
  } catch {
    // Ignore parse errors
  }
  return { ...DEFAULT_SETTINGS }
}

function saveSettings(settings: AccessibilitySettings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // localStorage unavailable
  }
}

function applySettings(settings: AccessibilitySettings) {
  const root = document.documentElement
  root.classList.toggle('high-contrast', settings.highContrast)
  root.classList.toggle('large-text', settings.largeText)
  root.classList.toggle('reduce-motion', settings.reduceMotion)
  root.classList.toggle('focus-visible', settings.focusIndicators)
}

interface ToggleRowProps {
  label: string
  description: string
  checked: boolean
  onChange: () => void
}

function ToggleRow({ label, description, checked, onChange }: ToggleRowProps) {
  return (
    <button
      onClick={onChange}
      className="flex items-center justify-between w-full py-2 px-1 rounded-md hover:bg-secondary/50 transition-colors text-left"
      role="switch"
      aria-checked={checked}
    >
      <div className="flex-1 min-w-0 mr-3">
        <div className="text-sm font-medium text-foreground">{label}</div>
        <div className="text-xs text-muted-foreground">{description}</div>
      </div>
      <div
        className={cn(
          'relative h-5 w-9 shrink-0 rounded-full transition-colors duration-200',
          checked ? 'bg-primary' : 'bg-secondary'
        )}
      >
        <div
          className={cn(
            'absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform duration-200',
            checked && 'translate-x-4'
          )}
        />
      </div>
    </button>
  )
}

export default function AccessibilityMenu() {
  const [open, setOpen] = useState(false)
  const [settings, setSettings] = useState<AccessibilitySettings>(loadSettings)
  const panelRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)

  // Apply on mount and when settings change
  useEffect(() => {
    applySettings(settings)
    saveSettings(settings)
  }, [settings])

  // Close on Escape
  useEffect(() => {
    if (!open) return
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false)
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [open])

  // Close on click outside
  const handleClickOutside = useCallback(
    (e: MouseEvent) => {
      if (
        panelRef.current &&
        !panelRef.current.contains(e.target as Node) &&
        buttonRef.current &&
        !buttonRef.current.contains(e.target as Node)
      ) {
        setOpen(false)
      }
    },
    []
  )

  useEffect(() => {
    if (!open) return
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [open, handleClickOutside])

  const toggle = (key: keyof AccessibilitySettings) => {
    setSettings((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  return (
    <div className="fixed bottom-4 right-4 z-[80]">
      {/* Panel */}
      {open && (
        <div
          ref={panelRef}
          className="absolute bottom-14 right-0 w-72 rounded-lg border border-border bg-card shadow-2xl animate-scale-in"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-border">
            <h3 className="text-sm font-semibold text-foreground">Accessibility</h3>
            <button
              onClick={() => setOpen(false)}
              className="p-1 rounded-md hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="px-3 py-2 space-y-1">
            <ToggleRow
              label="High Contrast"
              description="Increase contrast for better visibility"
              checked={settings.highContrast}
              onChange={() => toggle('highContrast')}
            />
            <ToggleRow
              label="Large Text"
              description="Increase base font size"
              checked={settings.largeText}
              onChange={() => toggle('largeText')}
            />
            <ToggleRow
              label="Reduced Motion"
              description="Minimize animations"
              checked={settings.reduceMotion}
              onChange={() => toggle('reduceMotion')}
            />
            <ToggleRow
              label="Focus Indicators"
              description="Enhanced focus rings for keyboard navigation"
              checked={settings.focusIndicators}
              onChange={() => toggle('focusIndicators')}
            />
          </div>
        </div>
      )}

      {/* Floating button */}
      <button
        ref={buttonRef}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          'flex items-center justify-center h-11 w-11 rounded-full shadow-lg transition-all duration-200',
          'bg-card border border-border text-muted-foreground hover:text-foreground hover:border-primary/50',
          'hover:scale-105 active:scale-95',
          open && 'border-primary/50 text-foreground'
        )}
        aria-label="Accessibility options"
        aria-expanded={open}
      >
        <Accessibility className="h-5 w-5" />
      </button>
    </div>
  )
}
