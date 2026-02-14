import { useState, useEffect } from 'react'
import { WifiOff } from 'lucide-react'

export default function OfflineBanner() {
  const [isOffline, setIsOffline] = useState(!navigator.onLine)
  const [show, setShow] = useState(!navigator.onLine)

  useEffect(() => {
    function handleOnline() {
      setIsOffline(false)
      // Keep showing briefly for the slide-out animation
      setTimeout(() => setShow(false), 400)
    }

    function handleOffline() {
      setIsOffline(true)
      setShow(true)
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  if (!show) return null

  return (
    <div
      className={`
        overflow-hidden transition-all duration-400 ease-in-out
        ${isOffline ? 'max-h-16 opacity-100' : 'max-h-0 opacity-0'}
      `}
    >
      <div className="bg-yellow-500/15 border-b border-yellow-500/30 px-4 py-2.5 flex items-center justify-center gap-2">
        <WifiOff className="h-4 w-4 text-yellow-400 flex-shrink-0" />
        <p className="text-sm text-yellow-300 font-medium">
          You are offline. Some features may be unavailable.
        </p>
      </div>
    </div>
  )
}
