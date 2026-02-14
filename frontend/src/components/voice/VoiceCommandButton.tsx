import { useState, useRef, useCallback, useEffect } from 'react'
import { Mic, MicOff, Loader2, X } from 'lucide-react'
import api from '@/services/api'

interface SpeechRecognitionEvent {
  results: { [index: number]: { [index: number]: { transcript: string; confidence: number } } }
  resultIndex: number
}

interface SpeechRecognitionInstance {
  continuous: boolean
  interimResults: boolean
  lang: string
  start(): void
  stop(): void
  abort(): void
  onresult: ((event: SpeechRecognitionEvent) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  onstart: (() => void) | null
}

declare global {
  interface Window {
    SpeechRecognition: new () => SpeechRecognitionInstance
    webkitSpeechRecognition: new () => SpeechRecognitionInstance
  }
}

export default function VoiceCommandButton() {
  const [isListening, setIsListening] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [processing, setProcessing] = useState(false)
  const [result, setResult] = useState<{ success: boolean; message: string } | null>(null)
  const [showPanel, setShowPanel] = useState(false)
  const [supported, setSupported] = useState(true)
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null)
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      setSupported(false)
    }
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
    }
  }, [])

  const startListening = useCallback(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) return

    const recognition = new SpeechRecognition()
    recognition.continuous = false
    recognition.interimResults = true
    recognition.lang = 'en-US'

    recognition.onstart = () => {
      setIsListening(true)
      setShowPanel(true)
      setTranscript('')
      setResult(null)
    }

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      let finalTranscript = ''
      let interimTranscript = ''
      for (let i = event.resultIndex; i < Object.keys(event.results).length; i++) {
        const result = event.results[i]
        if (result[0]) {
          const txt = result[0].transcript
          if ((event.results[i] as any).isFinal) {
            finalTranscript += txt
          } else {
            interimTranscript += txt
          }
        }
      }
      setTranscript(finalTranscript || interimTranscript)
    }

    recognition.onend = () => {
      setIsListening(false)
      // Auto-process if we have a transcript
      if (recognitionRef.current) {
        recognitionRef.current = null
      }
    }

    recognition.onerror = (event: { error: string }) => {
      console.error('Speech recognition error:', event.error)
      setIsListening(false)
      if (event.error !== 'no-speech' && event.error !== 'aborted') {
        setResult({ success: false, message: `Recognition error: ${event.error}` })
      }
    }

    recognitionRef.current = recognition
    recognition.start()
  }, [])

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop()
      recognitionRef.current = null
    }
    setIsListening(false)
  }, [])

  // Auto-submit after listening stops if we have a transcript
  useEffect(() => {
    if (!isListening && transcript && !processing && !result) {
      processCommand(transcript)
    }
  }, [isListening, transcript])

  const processCommand = async (text: string) => {
    if (!text.trim()) return
    setProcessing(true)

    try {
      const res = await api.post('/ai/voice-command', { transcript: text.trim() })
      const data = res.data?.data ?? res.data

      if (data.executionResult) {
        setResult({
          success: data.executionResult.success,
          message: data.executionResult.message,
        })
      } else if (data.parsed) {
        setResult({
          success: false,
          message: data.parsed.message || 'Command not confident enough to execute',
        })
      }
    } catch (err: any) {
      setResult({
        success: false,
        message: err.response?.data?.message || 'Failed to process voice command',
      })
    } finally {
      setProcessing(false)
      // Auto-dismiss after 4 seconds
      timeoutRef.current = setTimeout(() => {
        setShowPanel(false)
        setTranscript('')
        setResult(null)
      }, 4000)
    }
  }

  const handleToggle = () => {
    if (isListening) {
      stopListening()
    } else {
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
      setResult(null)
      setTranscript('')
      startListening()
    }
  }

  const handleClose = () => {
    stopListening()
    setShowPanel(false)
    setTranscript('')
    setResult(null)
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
  }

  if (!supported) return null

  return (
    <div className="relative">
      {/* Mic button */}
      <button
        onClick={handleToggle}
        className={`relative rounded-lg p-2 transition-all duration-200 hover:scale-105 ${
          isListening
            ? 'bg-red-500/20 text-red-400 hover:bg-red-500/30'
            : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
        }`}
        title="Voice Command"
      >
        {isListening ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
        {isListening && (
          <span className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full bg-red-500 animate-live-pulse" />
        )}
      </button>

      {/* Floating panel */}
      {showPanel && (
        <div className="absolute right-0 top-full mt-2 w-80 bg-card border border-border rounded-xl shadow-2xl overflow-hidden animate-scale-in z-50">
          <div className="flex items-center justify-between px-3 py-2 border-b border-border">
            <div className="flex items-center gap-2">
              <Mic className={`h-4 w-4 ${isListening ? 'text-red-400 animate-pulse' : 'text-muted-foreground'}`} />
              <span className="text-xs font-medium text-foreground">
                {isListening ? 'Listening...' : processing ? 'Processing...' : 'Voice Command'}
              </span>
            </div>
            <button onClick={handleClose} className="p-1 rounded hover:bg-secondary text-muted-foreground">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="p-3 space-y-2">
            {/* Transcript */}
            {transcript && (
              <div className="bg-secondary/50 rounded-lg p-2.5 border border-border">
                <span className="text-[10px] text-muted-foreground uppercase tracking-wider">Transcript</span>
                <p className="text-sm text-foreground mt-0.5">"{transcript}"</p>
              </div>
            )}

            {/* Processing */}
            {processing && (
              <div className="flex items-center gap-2 justify-center py-3">
                <Loader2 className="h-4 w-4 text-primary animate-spin" />
                <span className="text-sm text-muted-foreground">Processing command...</span>
              </div>
            )}

            {/* Listening animation */}
            {isListening && !transcript && (
              <div className="flex items-center justify-center gap-1 py-4">
                {[0, 1, 2, 3, 4].map(i => (
                  <div
                    key={i}
                    className="w-1 bg-red-400 rounded-full animate-pulse"
                    style={{
                      height: `${12 + Math.random() * 16}px`,
                      animationDelay: `${i * 0.15}s`,
                      animationDuration: '0.8s',
                    }}
                  />
                ))}
              </div>
            )}

            {/* Result */}
            {result && (
              <div className={`rounded-lg p-2.5 border ${
                result.success
                  ? 'bg-green-500/10 border-green-500/20'
                  : 'bg-red-500/10 border-red-500/20'
              }`}>
                <p className={`text-sm font-medium ${result.success ? 'text-green-400' : 'text-red-400'}`}>
                  {result.message}
                </p>
              </div>
            )}

            {/* Hints */}
            {!isListening && !processing && !result && (
              <p className="text-xs text-muted-foreground text-center py-1">
                Try: "Stop all robots" · "Send medication to Room 5"
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
