import api from './api'
import type { ApiResponse } from '@/types/api.types'

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
  timestamp: string
}

export interface AIChatResponse {
  message: string
  suggestions?: string[]
  analysis?: Record<string, unknown>
}

export async function sendChatMessage(
  message: string,
  conversationHistory: ChatMessage[]
): Promise<AIChatResponse> {
  const response = await api.post<ApiResponse<AIChatResponse>>('/ai/chat', {
    message,
    history: conversationHistory,
  })
  return response.data.data
}

export async function getAISuggestions(): Promise<string[]> {
  const response = await api.get<ApiResponse<string[]>>('/ai/suggestions')
  return response.data.data
}

export async function analyzeTask(taskId: string): Promise<AIChatResponse> {
  const response = await api.post<ApiResponse<AIChatResponse>>('/ai/analyze', {
    taskId,
  })
  return response.data.data
}
