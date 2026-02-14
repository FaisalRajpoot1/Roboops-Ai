import { useState } from 'react'
import { useRobotData } from '@/hooks/useRobotData'
import { useTaskManagement } from '@/hooks/useTaskManagement'
import FleetOverview from '@/components/dashboard/FleetOverview'
import RobotCard from '@/components/dashboard/RobotCard'
import TaskQueue from '@/components/dashboard/TaskQueue'
import MetricsPanel from '@/components/dashboard/MetricsPanel'
import QuickActions from '@/components/dashboard/QuickActions'
import LiveMap from '@/components/dashboard/LiveMap'
import SimulationControls from '@/components/dashboard/SimulationControls'
import AIDecisionWidget from '@/components/dashboard/AIDecisionWidget'
import CoordinationPanel from '@/components/dashboard/CoordinationPanel'
import AnomalyDetector from '@/components/dashboard/AnomalyDetector'
import ETAOverlay from '@/components/dashboard/ETAOverlay'
import ActivityFeed from '@/components/dashboard/ActivityFeed'
import RobotMessages from '@/components/dashboard/RobotMessages'
import RobotFPV from '@/components/robots/RobotFPV'
import WidgetCustomizer, { useDashboardLayout } from '@/components/dashboard/WidgetCustomizer'
import CommandBar from '@/components/command/CommandBar'
import LiveStatsTicker from '@/components/dashboard/LiveStatsTicker'
import ChargingOptimizer from '@/components/dashboard/ChargingOptimizer'
import BatteryPredictor from '@/components/dashboard/BatteryPredictor'
import OperatorNotes from '@/components/common/OperatorNotes'
import { DashboardSkeleton, SkeletonCard } from '@/components/common/LoadingSpinner'
import { Activity, AlertCircle, RefreshCw, Bot, Camera, Sliders } from 'lucide-react'

export default function Dashboard() {
  const { robots, loading: robotsLoading, error: robotsError, sendCommand } = useRobotData()
  const { loading: tasksLoading } = useTaskManagement()
  const [showFPV, setShowFPV] = useState(false)
  const [showWidgetCustomizer, setShowWidgetCustomizer] = useState(false)
  const { widgets, isVisible, updateWidgets } = useDashboardLayout()

  const loading = robotsLoading || tasksLoading

  return (
    <div className="space-y-6 bg-grid-pattern min-h-full animate-fade-in">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <h1 className="text-2xl font-bold text-foreground tracking-tight">
              Dashboard
            </h1>
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-green-500/10 border border-green-500/20">
              <span className="h-1.5 w-1.5 rounded-full bg-green-500 animate-live-pulse" />
              <span className="text-[10px] font-medium text-green-400 uppercase tracking-wider">
                Live
              </span>
            </span>
          </div>
          <p className="text-sm text-muted-foreground flex items-center gap-1.5">
            <Activity className="h-3.5 w-3.5" />
            Fleet operations overview -- real-time monitoring
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowFPV(!showFPV)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-green-500/10 text-green-400 border border-green-500/20 hover:bg-green-500/20 hover:border-green-500/40 transition-all duration-150"
            title="Toggle Robot Camera View"
          >
            <Camera className="h-3.5 w-3.5" />
            Robot Cam
          </button>
          <button
            onClick={() => setShowWidgetCustomizer(!showWidgetCustomizer)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-secondary text-muted-foreground border border-border hover:text-foreground hover:border-primary/30 transition-all duration-150"
            title="Customize Dashboard Widgets"
          >
            <Sliders className="h-3.5 w-3.5" />
          </button>
          <QuickActions />
        </div>
      </div>

      {/* Simulation Controls */}
      <SimulationControls />

      {/* Live Stats Ticker */}
      <LiveStatsTicker />

      {/* Loading state - show skeleton */}
      {loading && robots.length === 0 && (
        <DashboardSkeleton />
      )}

      {/* Error state */}
      {robotsError && robots.length === 0 && (
        <div className="flex items-center justify-center py-12 animate-fade-in">
          <div className="flex flex-col items-center gap-3 text-center">
            <div className="relative">
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="h-16 w-16 rounded-full bg-destructive/5 animate-live-pulse" />
              </div>
              <AlertCircle className="relative h-8 w-8 text-destructive animate-float" />
            </div>
            <span className="text-sm text-muted-foreground mt-2">{robotsError}</span>
            <p className="text-xs text-muted-foreground">The backend may be offline. Data will appear once the server is running.</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-2 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-secondary text-foreground rounded-lg hover:bg-secondary/80 transition-all duration-200 border border-border hover:scale-[1.02]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        </div>
      )}

      {/* Fleet overview stats */}
      {isVisible('fleet-overview') && <FleetOverview />}

      {/* AI Anomaly Detection */}
      {isVisible('anomaly-detector') && <AnomalyDetector />}

      {/* Main content: map + sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-slide-up" style={{ animationDelay: '100ms' }}>
        {isVisible('live-map') && (
          <div className="lg:col-span-2">
            <LiveMap />
          </div>
        )}
        <div className="space-y-6">
          {isVisible('task-queue') && <TaskQueue />}
          {isVisible('eta-overlay') && <ETAOverlay />}
          {isVisible('metrics-panel') && <MetricsPanel />}
          {isVisible('charging-optimizer') && <ChargingOptimizer />}
          {isVisible('battery-predictor') && <BatteryPredictor />}
        </div>
      </div>

      {/* AI Decision Widget + Coordination Panel */}
      {(isVisible('ai-decisions') || isVisible('coordination-panel')) && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-slide-up" style={{ animationDelay: '150ms' }}>
          {isVisible('ai-decisions') && (
            <div className="lg:col-span-1">
              <AIDecisionWidget />
            </div>
          )}
          {isVisible('coordination-panel') && (
            <div className="lg:col-span-2">
              <CoordinationPanel />
            </div>
          )}
        </div>
      )}

      {/* Live Activity Feed */}
      {isVisible('activity-feed') && (
        <div className="animate-slide-up" style={{ animationDelay: '175ms' }}>
          <ActivityFeed />
        </div>
      )}

      {/* Inter-Robot Messages */}
      {isVisible('robot-messages') && (
        <div className="animate-slide-up" style={{ animationDelay: '185ms' }}>
          <RobotMessages />
        </div>
      )}

      {/* Operator Notes */}
      {isVisible('operator-notes') && (
        <div className="animate-slide-up" style={{ animationDelay: '190ms' }}>
          <OperatorNotes />
        </div>
      )}

      {/* Robot cards */}
      {isVisible('robot-fleet') && (
        <div className="animate-slide-up" style={{ animationDelay: '200ms' }}>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold text-foreground">Robot Fleet</h2>
              {robots.length > 0 && (
                <span className="flex items-center justify-center h-5 min-w-[20px] px-1.5 rounded-full bg-primary/15 text-primary text-[10px] font-bold">
                  {robots.length}
                </span>
              )}
            </div>
            <span className="text-xs text-muted-foreground">
              {robots.filter((r) => r.status === 'active').length} of {robots.length} active
            </span>
          </div>
          {robots.length === 0 && !loading ? (
            <div className="rounded-lg border border-border bg-card p-8 text-center animate-fade-in">
              <div className="mb-3 animate-float">
                <Bot className="h-10 w-10 text-muted-foreground mx-auto" />
              </div>
              <p className="text-sm text-muted-foreground">No robots found. Make sure the backend is running.</p>
            </div>
          ) : loading && robots.length === 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {Array.from({ length: 3 }).map((_, i) => (
                <SkeletonCard key={i} />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {robots.map((robot) => (
                <RobotCard key={robot.id} robot={robot} onSendCommand={sendCommand} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Command Bar Overlay */}
      <CommandBar />

      {/* Robot First-Person View (floating panel) */}
      {showFPV && <RobotFPV onClose={() => setShowFPV(false)} />}

      {/* Widget Customizer Panel */}
      {showWidgetCustomizer && (
        <WidgetCustomizer
          widgets={widgets}
          onUpdate={updateWidgets}
          onClose={() => setShowWidgetCustomizer(false)}
        />
      )}
    </div>
  )
}
