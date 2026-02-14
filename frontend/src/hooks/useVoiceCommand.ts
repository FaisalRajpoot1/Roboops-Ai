import { useState, useCallback, useRef, useEffect } from 'react'
import api from '@/services/api'

export interface VoiceCommandState {
  isListening: boolean
  isProcessing: boolean
  transcript: string
  interimTranscript: string
  error: string | null
  isSupported: boolean
}

interface SpeechRecognitionEvent {
  results: SpeechRecognitionResultList
  resultIndex: number
}

interface SpeechRecognitionErrorEvent {
  error: string
  message?: string
}

interface SpeechRecognition extends EventTarget {
  continuous: boolean
  interimResults: boolean
  lang: string
  start(): void
  stop(): void
  abort(): void
  onresult: ((event: SpeechRecognitionEvent) => void) | null
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null
  onend: (() => void) | null
  onstart: (() => void) | null
  onspeechend: (() => void) | null
}

declare global {
  interface Window {
    SpeechRecognition: new () => SpeechRecognition
    webkitSpeechRecognition: new () => SpeechRecognition
  }
}

function getSpeechRecognition(): (new () => SpeechRecognition) | null {
  if (typeof window === 'undefined') return null
  return window.SpeechRecognition || window.webkitSpeechRecognition || null
}

export interface VoiceExecutionResult {
  parsed: {
    action: string
    parameters: Record<string, string>
    confidence: number
    message: string
  }
  executionResult: {
    success: boolean
    action: string
    message: string
    data?: unknown
  } | null
}

export function useVoiceCommand(onTranscript: (text: string, executionResult?: VoiceExecutionResult) => void) {
  const [state, setState] = useState<VoiceCommandState>({
    isListening: false,
    isProcessing: false,
    transcript: '',
    interimTranscript: '',
    error: null,
    isSupported: !!getSpeechRecognition(),
  })

  const recognitionRef = useRef<SpeechRecognition | null>(null)
  const onTranscriptRef = useRef(onTranscript)

  useEffect(() => {
    onTranscriptRef.current = onTranscript
  }, [onTranscript])

  const startListening = useCallback(() => {
    const SpeechRecognitionClass = getSpeechRecognition()
    if (!SpeechRecognitionClass) {
      setState(prev => ({ ...prev, error: 'Speech recognition is not supported in this browser. Try Chrome or Edge.' }))
      return
    }

    // Stop any existing recognition
    if (recognitionRef.current) {
      recognitionRef.current.abort()
    }

    const recognition = new SpeechRecognitionClass()
    recognition.continuous = false
    recognition.interimResults = true
    recognition.lang = 'en-US'

    recognition.onstart = () => {
      setState(prev => ({
        ...prev,
        isListening: true,
        transcript: '',
        interimTranscript: '',
        error: null,
      }))
    }

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      let interim = ''
      let final = ''

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]
        if (result.isFinal) {
          final += result[0].transcript
        } else {
          interim += result[0].transcript
        }
      }

      setState(prev => ({
        ...prev,
        transcript: final || prev.transcript,
        interimTranscript: interim,
      }))
    }

    recognition.onspeechend = () => {
      recognition.stop()
    }

    recognition.onend = () => {
      setState(prev => {
        const finalText = prev.transcript || prev.interimTranscript
        if (finalText.trim()) {
          // First try to execute as a voice command, then pass to chat
          setState(s => ({ ...s, isProcessing: true }))
          api.post('/ai/voice-command', { transcript: finalText.trim() })
            .then(response => {
              const result: VoiceExecutionResult = response.data?.data ?? response.data
              onTranscriptRef.current(finalText.trim(), result)
            })
            .catch(() => {
              // Fallback: just send as a chat message
              onTranscriptRef.current(finalText.trim())
            })
            .finally(() => {
              setState(s => ({ ...s, isProcessing: false }))
            })
        }
        return {
          ...prev,
          isListening: false,
          interimTranscript: '',
        }
      })
      recognitionRef.current = null
    }

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      let errorMessage = 'Speech recognition error'
      switch (event.error) {
        case 'no-speech':
          errorMessage = 'No speech detected. Please try again.'
          break
        case 'audio-capture':
          errorMessage = 'No microphone found. Please check your mic.'
          break
        case 'not-allowed':
          errorMessage = 'Microphone access denied. Please allow mic access.'
          break
        case 'network':
          errorMessage = 'Network error during speech recognition.'
          break
        case 'aborted':
          // User cancelled — not an error
          setState(prev => ({ ...prev, isListening: false, isProcessing: false }))
          return
      }

      setState(prev => ({
        ...prev,
        isListening: false,
        isProcessing: false,
        error: errorMessage,
      }))
      recognitionRef.current = null
    }

    recognitionRef.current = recognition
    recognition.start()
  }, [])

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop()
    }
  }, [])

  const toggleListening = useCallback(() => {
    if (state.isListening) {
      stopListening()
    } else {
      startListening()
    }
  }, [state.isListening, startListening, stopListening])

  const clearError = useCallback(() => {
    setState(prev => ({ ...prev, error: null }))
  }, [])

  return {
    ...state,
    startListening,
    stopListening,
    toggleListening,
    clearError,
  }
}
