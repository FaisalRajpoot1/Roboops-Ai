export interface SuccessResponseBody<T = unknown> {
  success: true
  message: string
  data: T
}

export interface ErrorResponseBody {
  success: false
  message: string
  statusCode: number
}

export function successResponse<T = unknown>(data: T, message = 'Success'): SuccessResponseBody<T> {
  return { success: true, message, data }
}

export function errorResponse(message: string, statusCode = 500): ErrorResponseBody {
  return { success: false, message, statusCode }
}
