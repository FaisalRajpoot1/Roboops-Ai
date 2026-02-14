import { createSlice, type PayloadAction } from '@reduxjs/toolkit'

type Theme = 'dark' | 'light'

interface UIState {
  sidebarOpen: boolean
  activeView: string
  theme: Theme
}

function getInitialTheme(): Theme {
  try {
    const stored = localStorage.getItem('roboops_theme')
    if (stored === 'light' || stored === 'dark') return stored
  } catch {
    // localStorage unavailable
  }
  return 'dark'
}

const initialState: UIState = {
  sidebarOpen: true,
  activeView: 'dashboard',
  theme: getInitialTheme(),
}

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    toggleSidebar(state) {
      state.sidebarOpen = !state.sidebarOpen
    },
    setActiveView(state, action: PayloadAction<string>) {
      state.activeView = action.payload
    },
    setTheme(state, action: PayloadAction<Theme>) {
      state.theme = action.payload
      try {
        localStorage.setItem('roboops_theme', action.payload)
      } catch {
        // localStorage unavailable
      }
    },
  },
})

export const { toggleSidebar, setActiveView, setTheme } = uiSlice.actions
export default uiSlice.reducer
