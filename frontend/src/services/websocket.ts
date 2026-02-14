import { io, Socket } from 'socket.io-client'
import { WS_URL } from '@/config/api.config'
import { APP_CONFIG } from '@/config/app.config'

let socket: Socket | null = null

export function connectWebSocket(): Socket {
  if (socket?.connected) return socket

  socket = io(WS_URL, {
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: APP_CONFIG.wsReconnectInterval,
    reconnectionAttempts: Infinity,
  })

  socket.on('connect', () => {
    console.log('WebSocket connected:', socket?.id)
    socket?.emit('join:fleet')
  })

  socket.on('disconnect', (reason) => {
    console.log('WebSocket disconnected:', reason)
  })

  socket.on('connect_error', (error) => {
    console.error('WebSocket connection error:', error.message)
  })

  return socket
}

export function getSocket(): Socket | null {
  return socket
}

export function disconnectWebSocket(): void {
  if (socket) {
    socket.disconnect()
    socket = null
  }
}
