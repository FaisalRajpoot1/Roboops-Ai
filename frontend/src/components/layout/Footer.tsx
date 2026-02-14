import { useState, useEffect } from 'react'
import { getSocket } from '@/services/websocket'
import { Bot, Wifi, WifiOff, Radio } from 'lucide-react'

export default function Footer() {
  const [wsConnected, setWsConnected] = useState(false)
  const [simStatus, setSimStatus] = useState<string | null>(null)

  useEffect(() => {
    function checkConnection() {
      const socket = getSocket()
      setWsConnected(socket?.connected ?? false)
    }

    // Check immediately and then poll every 2 seconds
    checkConnection()
    const interval = setInterval(checkConnection, 2000)

    // Also listen for socket events if available
    const socket = getSocket()
    if (socket) {
      const onConnect = () => setWsConnected(true)
      const onDisconnect = () => setWsConnected(false)
      const onSimStatus = (data: any) => {
        if (data && typeof data === 'object' && data.status) {
          setSimStatus(data.status)
        }
      }

      socket.on('connect', onConnect)
      socket.on('disconnect', onDisconnect)
      socket.on('simulation:status', onSimStatus)

      return () => {
        clearInterval(interval)
        socket.off('connect', onConnect)
        socket.off('disconnect', onDisconnect)
        socket.off('simulation:status', onSimStatus)
      }
    }

    return () => clearInterval(interval)
  }, [])

  return (
    <footer className="border-t border-border bg-card/50 backdrop-blur-sm">
      <div className="flex items-center justify-between px-6 py-3">
        {/* Left - Branding */}
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Bot className="h-3.5 w-3.5 text-primary" />
          <span>
            RoboOps AI &copy; {new Date().getFullYear()} | Powered by Gemini AI | v1.0.0
          </span>
        </div>

        {/* Right - Status indicators */}
        <div className="flex items-center gap-4">
          {/* Simulation status */}
          {simStatus && (
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Radio className="h-3 w-3" />
              <span>Sim: <span className="text-foreground capitalize">{simStatus}</span></span>
            </div>
          )}

          {/* WebSocket connection status */}
          <div className="flex items-center gap-1.5">
            {wsConnected ? (
              <>
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75 animate-ping" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" />
                </span>
                <Wifi className="h-3 w-3 text-green-400" />
                <span className="text-xs text-green-400">Connected</span>
              </>
            ) : (
              <>
                <span className="inline-flex h-2 w-2 rounded-full bg-red-500" />
                <WifiOff className="h-3 w-3 text-red-400" />
                <span className="text-xs text-red-400">Disconnected</span>
              </>
            )}
          </div>
        </div>
      </div>
    </footer>
  )
}
