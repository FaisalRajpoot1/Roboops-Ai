import { useState, useCallback } from 'react'
import {
  Sliders,
  X,
  RotateCcw,
  Eye,
  EyeOff,
  BarChart3,
  AlertTriangle,
  Map,
  ListChecks,
  Clock,
  Activity,
  Cpu,
  Layers,
  Terminal,
  Bot,
  MessageSquare,
  BatteryCharging,
  BatteryWarning,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import type { LucideIcon } from 'lucide-react'

// ── Types ─────────────────────────────────────────────────────────────────

export interface WidgetConfig {
  id: string
  label: string
  icon: LucideIcon
  visible: boolean
}

// ── Constants ─────────────────────────────────────────────────────────────

const STORAGE_KEY = 'roboops_dashboard_layout'

const DEFAULT_WIDGETS: WidgetConfig[] = [
  { id: 'fleet-overview', label: 'Fleet Overview', icon: BarChart3, visible: true },
  { id: 'anomaly-detector', label: 'Anomaly Detector', icon: AlertTriangle, visible: true },
  { id: 'live-map', label: 'Live Map', icon: Map, visible: true },
  { id: 'task-queue', label: 'Task Queue', icon: ListChecks, visible: true },
  { id: 'eta-overlay', label: 'ETA Overlay', icon: Clock, visible: true },
  { id: 'metrics-panel', label: 'Metrics Panel', icon: Activity, visible: true },
  { id: 'ai-decisions', label: 'AI Decisions', icon: Cpu, visible: true },
  { id: 'coordination-panel', label: 'Coordination Panel', icon: Layers, visible: true },
  { id: 'activity-feed', label: 'Activity Feed', icon: Terminal, visible: true },
  { id: 'robot-fleet', label: 'Robot Fleet', icon: Bot, visible: true },
  { id: 'robot-messages', label: 'Robot Messages', icon: MessageSquare, visible: true },
  { id: 'charging-optimizer', label: 'Charging Optimizer', icon: BatteryCharging, visible: true },
  { id: 'battery-predictor', label: 'Battery Predictor', icon: BatteryWarning, visible: true },
]

// ── Persistence helpers ──────────────────────────────────────────────────

function loadLayout(): WidgetConfig[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_WIDGETS.map((w) => ({ ...w }))
    const saved: Array<{ id: string; visible: boolean }> = JSON.parse(raw)
    const savedMap = new Map(saved.map((s) => [s.id, s.visible]))
    // Merge: preserve default order & icons, apply saved visibility
    return DEFAULT_WIDGETS.map((w) => ({
      ...w,
      visible: savedMap.has(w.id) ? savedMap.get(w.id)! : w.visible,
    }))
  } catch {
    return DEFAULT_WIDGETS.map((w) => ({ ...w }))
  }
}

function saveLayout(widgets: WidgetConfig[]): void {
  const toSave = widgets.map((w) => ({ id: w.id, visible: w.visible }))
  localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave))
}

// ── Hooks ────────────────────────────────────────────────────────────────

export function useDashboardLayout() {
  const [widgets, setWidgets] = useState<WidgetConfig[]>(loadLayout)

  const isVisible = useCallback(
    (widgetId: string): boolean => {
      const w = widgets.find((ww) => ww.id === widgetId)
      return w?.visible ?? true
    },
    [widgets]
  )

  const updateWidgets = useCallback((next: WidgetConfig[]) => {
    setWidgets(next)
    saveLayout(next)
  }, [])

  return { widgets, isVisible, updateWidgets }
}

// ── Component ─────────────────────────────────────────────────────────────

interface WidgetCustomizerProps {
  widgets: WidgetConfig[]
  onUpdate: (widgets: WidgetConfig[]) => void
  onClose: () => void
}

export default function WidgetCustomizer({
  widgets,
  onUpdate,
  onClose,
}: WidgetCustomizerProps) {
  const toggleWidget = (id: string) => {
    const next = widgets.map((w) =>
      w.id === id ? { ...w, visible: !w.visible } : w
    )
    onUpdate(next)
  }

  const resetToDefault = () => {
    const defaults = DEFAULT_WIDGETS.map((w) => ({ ...w }))
    onUpdate(defaults)
  }

  const visibleCount = widgets.filter((w) => w.visible).length

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-end" onClick={onClose}>
      <div
        className="mt-20 mr-6 w-80 rounded-lg border border-border bg-card shadow-2xl overflow-hidden animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border/50 bg-secondary/30">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-primary" />
            <span className="text-sm font-semibold text-foreground">
              Dashboard Widgets
            </span>
            <span className="text-[10px] text-muted-foreground">
              ({visibleCount}/{widgets.length})
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Widget list */}
        <div className="max-h-[400px] overflow-y-auto p-2 space-y-1">
          {widgets.map((widget) => {
            const Icon = widget.icon
            return (
              <button
                key={widget.id}
                onClick={() => toggleWidget(widget.id)}
                className={cn(
                  'w-full flex items-center gap-3 px-3 py-2.5 rounded-md transition-all duration-150',
                  widget.visible
                    ? 'bg-primary/5 hover:bg-primary/10 border border-primary/10'
                    : 'hover:bg-secondary/50 border border-transparent opacity-60'
                )}
              >
                <Icon
                  className={cn(
                    'h-4 w-4 shrink-0 transition-colors',
                    widget.visible ? 'text-primary' : 'text-muted-foreground'
                  )}
                />
                <span
                  className={cn(
                    'text-xs font-medium flex-1 text-left transition-colors',
                    widget.visible ? 'text-foreground' : 'text-muted-foreground'
                  )}
                >
                  {widget.label}
                </span>
                {widget.visible ? (
                  <Eye className="h-3.5 w-3.5 text-primary shrink-0" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                )}
              </button>
            )
          })}
        </div>

        {/* Footer */}
        <div className="border-t border-border/50 px-4 py-3">
          <button
            onClick={resetToDefault}
            className="flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors w-full justify-center border border-border"
          >
            <RotateCcw className="h-3 w-3" />
            Reset to Default
          </button>
        </div>
      </div>
    </div>
  )
}
