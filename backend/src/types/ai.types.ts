export interface AIChatResponse {
  message: string
  suggestions?: string[]
  analysis?: Record<string, unknown>
  model: 'gemini' | 'mock'
}

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface ProactiveSuggestion {
  id: string
  type: 'warning' | 'optimization' | 'maintenance' | 'info'
  title: string
  message: string
  robotId?: string
  taskId?: string
  action?: string
  timestamp: string
}
