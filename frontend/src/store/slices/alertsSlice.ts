import { createSlice, type PayloadAction } from '@reduxjs/toolkit'

export interface Alert {
  id: string
  severity: 'critical' | 'warning' | 'info'
  message: string
  robotId: string | null
  taskId: string | null
  timestamp: string
  acknowledged: boolean
}

interface AlertsState {
  alerts: Alert[]
  unreadCount: number
}

const initialState: AlertsState = {
  alerts: [],
  unreadCount: 0,
}

const alertsSlice = createSlice({
  name: 'alerts',
  initialState,
  reducers: {
    setAlerts(state, action: PayloadAction<Alert[]>) {
      state.alerts = action.payload
      state.unreadCount = action.payload.filter((a) => !a.acknowledged).length
    },
    addAlert(state, action: PayloadAction<Alert>) {
      state.alerts.unshift(action.payload)
      if (!action.payload.acknowledged) {
        state.unreadCount += 1
      }
    },
    acknowledgeAlert(state, action: PayloadAction<string>) {
      const alert = state.alerts.find((a) => a.id === action.payload)
      if (alert && !alert.acknowledged) {
        alert.acknowledged = true
        state.unreadCount = Math.max(0, state.unreadCount - 1)
      }
    },
    clearAlerts(state) {
      state.alerts = []
      state.unreadCount = 0
    },
    markAllRead(state) {
      state.alerts.forEach((a) => {
        a.acknowledged = true
      })
      state.unreadCount = 0
    },
    markRead(state, action: PayloadAction<string>) {
      const alert = state.alerts.find((a) => a.id === action.payload)
      if (alert && !alert.acknowledged) {
        alert.acknowledged = true
        state.unreadCount = Math.max(0, state.unreadCount - 1)
      }
    },
  },
})

export const { setAlerts, addAlert, acknowledgeAlert, clearAlerts, markAllRead, markRead } =
  alertsSlice.actions
export default alertsSlice.reducer
