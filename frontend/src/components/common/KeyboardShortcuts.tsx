import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { X, Keyboard } from 'lucide-react'
import { cn } from '@/lib/utils'

interface ShortcutItem {
  keys: string[]
  description: string
}

interface ShortcutSection {
  title: string
  shortcuts: ShortcutItem[]
}

const sections: ShortcutSection[] = [
  {
    title: 'Navigation',
    shortcuts: [
      { keys: ['g', 'd'], description: 'Go to Dashboard' },
      { keys: ['g', 't'], description: 'Go to Tasks' },
      { keys: ['g', 'a'], description: 'Go to Analytics' },
      { keys: ['g', 'c'], description: 'Go to AI Copilot' },
      { keys: ['g', 'l'], description: 'Go to Logs' },
      { keys: ['g', 's'], description: 'Go to Settings' },
    ],
  },
  {
    title: 'Actions',
    shortcuts: [
      { keys: ['Ctrl', 'K'], description: 'Open Command Bar' },
      { keys: ['?'], description: 'Show Keyboard Shortcuts' },
      { keys: ['Ctrl', 'E'], description: 'Toggle Emergency Mode' },
    ],
  },
  {
    title: 'Map',
    shortcuts: [
      { keys: ['1'], description: 'Select Floor 1 (when map focused)' },
      { keys: ['2'], description: 'Select Floor 2 (when map focused)' },
      { keys: ['3'], description: 'Select Floor 3 (when map focused)' },
    ],
  },
]

function KeyBadge({ label }: { label: string }) {
  return (
    <kbd
      className={cn(
        'inline-flex items-center justify-center min-w-[28px] h-7 px-2',
        'rounded-md border border-border bg-secondary text-xs font-mono font-semibold',
        'text-foreground shadow-sm'
      )}
    >
      {label}
    </kbd>
  )
}

export default function KeyboardShortcuts() {
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const [gPending, setGPending] = useState(false)

  const handleClose = useCallback(() => setOpen(false), [])

  // Global key listener for `?` to open, Escape to close, and g+key combos
  useEffect(() => {
    let gTimeout: ReturnType<typeof setTimeout> | null = null

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      const isInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable

      // Always allow Escape to close
      if (e.key === 'Escape' && open) {
        setOpen(false)
        return
      }

      // Don't trigger shortcuts when typing in inputs
      if (isInput) return

      // `?` opens shortcuts panel (Shift+/ on most keyboards)
      if (e.key === '?' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault()
        setOpen((prev) => !prev)
        return
      }

      // Ctrl+E for emergency toggle
      if (e.key === 'e' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault()
        // Dispatch a click on the emergency button
        const emergencyBtn = document.querySelector('[title*="Emergency"]') as HTMLButtonElement | null
        emergencyBtn?.click()
        return
      }

      // Two-key combo: g + <key>
      if (e.key === 'g' && !e.ctrlKey && !e.metaKey && !gPending) {
        setGPending(true)
        gTimeout = setTimeout(() => setGPending(false), 800)
        return
      }

      if (gPending) {
        setGPending(false)
        if (gTimeout) clearTimeout(gTimeout)

        const navMap: Record<string, string> = {
          d: '/',
          t: '/tasks',
          a: '/analytics',
          c: '/copilot',
          l: '/logs',
          s: '/settings',
        }

        const path = navMap[e.key]
        if (path) {
          e.preventDefault()
          navigate(path)
          return
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      if (gTimeout) clearTimeout(gTimeout)
    }
  }, [open, gPending, navigate])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm animate-backdrop"
        onClick={handleClose}
      />
      {/* Panel */}
      <div className="relative z-10 w-full max-w-lg mx-4 bg-card border border-border rounded-xl shadow-2xl animate-scale-in overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div className="flex items-center gap-2.5">
            <Keyboard className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-semibold text-foreground">Keyboard Shortcuts</h2>
          </div>
          <button
            onClick={handleClose}
            className="p-1 rounded-md hover:bg-secondary transition-all duration-200 text-muted-foreground hover:text-foreground hover:scale-110"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Sections */}
        <div className="px-6 py-4 max-h-[65vh] overflow-y-auto space-y-6">
          {sections.map((section) => (
            <div key={section.title}>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">
                {section.title}
              </h3>
              <div className="space-y-2">
                {section.shortcuts.map((shortcut) => (
                  <div
                    key={shortcut.description}
                    className="flex items-center justify-between py-1.5"
                  >
                    <span className="text-sm text-foreground">{shortcut.description}</span>
                    <div className="flex items-center gap-1">
                      {shortcut.keys.map((key, i) => (
                        <span key={i} className="flex items-center gap-1">
                          {i > 0 && (
                            <span className="text-xs text-muted-foreground mx-0.5">+</span>
                          )}
                          <KeyBadge label={key} />
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-border bg-secondary/30">
          <p className="text-xs text-muted-foreground text-center">
            Press <KeyBadge label="?" /> to toggle this panel &middot; <KeyBadge label="Esc" /> to close
          </p>
        </div>
      </div>
    </div>
  )
}
