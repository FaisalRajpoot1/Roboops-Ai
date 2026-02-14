import EfficiencyMetrics from '@/components/analytics/EfficiencyMetrics'
import Leaderboard from '@/components/analytics/Leaderboard'
import PredictiveAnalytics from '@/components/analytics/PredictiveAnalytics'
import PerformanceCharts from '@/components/analytics/PerformanceCharts'
import HeatmapView from '@/components/analytics/HeatmapView'
import ComparisonCharts from '@/components/analytics/ComparisonCharts'
import ExportData from '@/components/analytics/ExportData'
import AnalyticsQuery from '@/components/analytics/AnalyticsQuery'
import AIInsights from '@/components/analytics/AIInsights'
import ShiftHandoff from '@/components/analytics/ShiftHandoff'
import IncidentReports from '@/components/analytics/IncidentReports'
import WhatIfSimulator from '@/components/analytics/WhatIfSimulator'
import SLAMonitor from '@/components/analytics/SLAMonitor'
import TimelineComparison from '@/components/analytics/TimelineComparison'
import CostCalculator from '@/components/analytics/CostCalculator'
import EnergyDashboard from '@/components/analytics/EnergyDashboard'

export default function Analytics() {
  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            Analytics &amp; Reporting
          </h1>
          <p className="mt-1 text-muted-foreground">
            Fleet performance metrics and operational insights
          </p>
        </div>
        <ExportData />
      </div>
      <AnalyticsQuery />
      <AIInsights />
      <EfficiencyMetrics />
      <SLAMonitor />
      <Leaderboard />
      <PredictiveAnalytics />
      <PerformanceCharts />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <HeatmapView />
        <ComparisonCharts />
      </div>
      <TimelineComparison />
      <CostCalculator />
      <EnergyDashboard />
      <WhatIfSimulator />
      <ShiftHandoff />
      <IncidentReports />
    </div>
  )
}
