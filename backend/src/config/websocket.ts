import type { ServerOptions } from 'socket.io'
import { environment } from './environment'

export const websocketConfig: Partial<ServerOptions> = {
  cors: {
    origin: environment.corsOrigin,
    methods: ['GET', 'POST'],
    credentials: true,
  },
  transports: ['websocket', 'polling'],
  pingInterval: 25000,
  pingTimeout: 20000,
  connectTimeout: 45000,
}
