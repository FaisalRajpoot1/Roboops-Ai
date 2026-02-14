import { createSlice, type PayloadAction } from '@reduxjs/toolkit'

export interface KPIs {
  deliveriesToday: number
  avgDeliveryTime: number
  successRate: number
  costSavings: number
  fleetUtilization: number
  peakHour: string
}

export interface ChartDataPoint {
  label: string
  value: number
  [key: string]: string | number
}

interface AnalyticsState {
  kpis: KPIs
  chartData: ChartDataPoint[]
}

const initialState: AnalyticsState = {
  kpis: {
    deliveriesToday: 0,
    avgDeliveryTime: 0,
    successRate: 0,
    costSavings: 0,
    fleetUtilization: 0,
    peakHour: '—',
  },
  chartData: [],
}

const analyticsSlice = createSlice({
  name: 'analytics',
  initialState,
  reducers: {
    updateKPIs(state, action: PayloadAction<Partial<KPIs>>) {
      state.kpis = { ...state.kpis, ...action.payload }
    },
    setChartData(state, action: PayloadAction<ChartDataPoint[]>) {
      state.chartData = action.payload
    },
  },
})

export const { updateKPIs, setChartData } = analyticsSlice.actions
export default analyticsSlice.reducer
