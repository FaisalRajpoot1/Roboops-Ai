import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { BrowserRouter } from 'react-router-dom'
import { store } from '@/store'
import App from './App'
import './index.css'

// Apply initial theme class from store
const initialTheme = store.getState().ui.theme
document.documentElement.classList.toggle('dark', initialTheme === 'dark')
document.documentElement.classList.toggle('light', initialTheme === 'light')

// Keep theme class in sync with store changes
store.subscribe(() => {
  const theme = store.getState().ui.theme
  document.documentElement.classList.toggle('dark', theme === 'dark')
  document.documentElement.classList.toggle('light', theme === 'light')
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Provider store={store}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </Provider>
  </StrictMode>,
)

// Register service worker for PWA
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}
