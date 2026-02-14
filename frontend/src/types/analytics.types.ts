export interface KPIs {
  deliveriesToday: number
  deliveriesTodayChange: number
  avgDeliveryTime: number
  avgDeliveryTimeChange: number
  successRate: number
  successRateChange: number
  costSavings: number
  costSavingsChange: number
  fleetUtilization: number
  fleetUtilizationChange: number
  peakHour: string
}

export interface TimeSeriesDataPoint {
  timestamp: string
  value: number
  label?: string
}

export interface ChartDataPoint {
  name: string
  value: number
  color?: string
}

export interface DeliveryChartData {
  completionRate: TimeSeriesDataPoint[]
  avgDeliveryTime: TimeSeriesDataPoint[]
  robotUtilization: {
    timestamp: string
    active: number
    idle: number
    charging: number
    offline: number
  }[]
  taskDistribution: ChartDataPoint[]
}

export interface HeatmapCell {
  day: string
  hour: number
  value: number
}

export interface PerformanceComparison {
  metric: string
  current: number
  previous: number
  change: number
  unit: string
}
