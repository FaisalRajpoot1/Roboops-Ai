import { configureStore } from '@reduxjs/toolkit'
import robotsReducer from './slices/robotsSlice'
import tasksReducer from './slices/tasksSlice'
import analyticsReducer from './slices/analyticsSlice'
import alertsReducer from './slices/alertsSlice'
import uiReducer from './slices/uiSlice'
import authReducer from './slices/authSlice'
import emergencyReducer from './slices/emergencySlice'

export const store = configureStore({
  reducer: {
    robots: robotsReducer,
    tasks: tasksReducer,
    analytics: analyticsReducer,
    alerts: alertsReducer,
    ui: uiReducer,
    auth: authReducer,
    emergency: emergencyReducer,
  },
})

export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch
