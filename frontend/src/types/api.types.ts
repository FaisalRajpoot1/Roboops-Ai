export interface ApiResponse<T = unknown> {
  success: boolean
  message: string
  data: T
}

export interface PaginatedResponse<T = unknown> {
  success: boolean
  message: string
  data: T[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}

export interface ApiError {
  success: false
  message: string
  statusCode: number
  errors?: Record<string, string[]>
}

export interface WebSocketMessage<T = unknown> {
  event: string
  data: T
  timestamp: string
}
