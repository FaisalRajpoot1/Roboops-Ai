import { useState, useCallback } from 'react'
import api from '@/services/api'
import type { ChatMessage, AIChatResponse } from '@/services/gemini'

// Action command patterns that should be executed directly
const ACTION_PATTERNS = [
  /^(send|deliver|transport|move)\s+.+\s+(to|from)\s+/i,
  /^(stop|halt|pause)\s+(all|atlas|nova|titan|robot|bot)/i,
  /^(resume|start|restart)\s+(all|atlas|nova|titan|robot|bot|simulation|fleet)/i,
  /^(charge|recharge)\s+(atlas|nova|titan|robot|bot)/i,
  /^(create|new|add)\s+(task|delivery|order)/i,
  /^emergency\s+stop/i,
  /^(send|take)\s+(atlas|nova|titan)\s+to\s+charg/i,
]

function isActionCommand(text: string): boolean {
  return ACTION_PATTERNS.some(pattern => pattern.test(text.trim()))
}

export function useAICopilot() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [suggestions, setSuggestions] = useState<string[]>([])

  const sendMessage = useCallback(async (content: string) => {
    const userMessage: ChatMessage = {
      role: 'user',
      content,
      timestamp: new Date().toISOString(),
    }

    setMessages((prev) => [...prev, userMessage])
    setIsLoading(true)

    try {
      // Check if this looks like an actionable command
      const cleanContent = content.replace(/^\[Voice\]\s*/i, '').replace(/^\[Voice Command\]\s*/i, '')

      if (isActionCommand(cleanContent)) {
        // Try to execute as a fleet command first
        try {
          const cmdResponse = await api.post('/ai/voice-command', { transcript: cleanContent })
          const cmdData = cmdResponse.data?.data ?? cmdResponse.data

          if (cmdData?.executionResult?.success) {
            const exec = cmdData.executionResult
            const parsed = cmdData.parsed

            const resultMessage: ChatMessage = {
              role: 'assistant',
              content:
                `**Command Executed Successfully**\n\n` +
                `- **Action:** ${parsed.action.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase())}\n` +
                `- **Result:** ${exec.message}\n` +
                `- **Confidence:** ${Math.round(parsed.confidence * 100)}%\n\n` +
                `The command has been executed on the fleet. You can check the dashboard for live updates.`,
              timestamp: new Date().toISOString(),
            }

            setMessages((prev) => [...prev, resultMessage])
            setIsLoading(false)
            return { message: resultMessage.content, suggestions: [] } as AIChatResponse
          }
        } catch {
          // Fall through to regular chat
        }
      }

      // Regular chat message
      const response = await api.post('/ai/chat', {
        message: content,
        conversationHistory: messages,
      })

      const data: AIChatResponse = response.data?.data ?? response.data

      const assistantMessage: ChatMessage = {
        role: 'assistant',
        content: data.message || data.toString(),
        timestamp: new Date().toISOString(),
      }

      setMessages((prev) => [...prev, assistantMessage])

      if (data.suggestions) {
        setSuggestions(data.suggestions)
      }

      return data
    } catch (error) {
      const errorMessage: ChatMessage = {
        role: 'assistant',
        content: 'Sorry, I encountered an error processing your request. The AI service may be unavailable. Please try again later.',
        timestamp: new Date().toISOString(),
      }
      setMessages((prev) => [...prev, errorMessage])
      throw error
    } finally {
      setIsLoading(false)
    }
  }, [messages])

  const loadSuggestions = useCallback(async () => {
    try {
      const response = await api.get('/ai/suggestions')
      const data = response.data?.data ?? response.data
      if (Array.isArray(data)) {
        setSuggestions(data)
      }
    } catch (error) {
      console.error('Failed to load AI suggestions:', error)
    }
  }, [])

  const clearConversation = useCallback(() => {
    setMessages([])
    setSuggestions([])
  }, [])

  return {
    messages,
    isLoading,
    suggestions,
    sendMessage,
    loadSuggestions,
    clearConversation,
  }
}
