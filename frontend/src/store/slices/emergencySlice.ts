import { createSlice, type PayloadAction } from '@reduxjs/toolkit'

interface EmergencyState {
  active: boolean
  activatedAt: string | null
  pausedTasks: number
}

const initialState: EmergencyState = {
  active: false,
  activatedAt: null,
  pausedTasks: 0,
}

const emergencySlice = createSlice({
  name: 'emergency',
  initialState,
  reducers: {
    setEmergencyActive(state, action: PayloadAction<{ activatedAt: string; pausedTasks: number }>) {
      state.active = true
      state.activatedAt = action.payload.activatedAt
      state.pausedTasks = action.payload.pausedTasks
    },
    setEmergencyInactive(state) {
      state.active = false
      state.activatedAt = null
      state.pausedTasks = 0
    },
    setEmergencyStatus(state, action: PayloadAction<EmergencyState>) {
      state.active = action.payload.active
      state.activatedAt = action.payload.activatedAt
      state.pausedTasks = action.payload.pausedTasks
    },
  },
})

export const { setEmergencyActive, setEmergencyInactive, setEmergencyStatus } = emergencySlice.actions
export default emergencySlice.reducer
