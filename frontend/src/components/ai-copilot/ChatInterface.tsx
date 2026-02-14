import { useState, useRef, useEffect, useCallback } from 'react'
import { Send, Bot, User, Copy, Check, Trash2, Sparkles, RefreshCw, ThumbsUp, ThumbsDown, Mic, MicOff, Volume2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAICopilot } from '@/hooks/useAICopilot'
import { useVoiceCommand, type VoiceExecutionResult } from '@/hooks/useVoiceCommand'
import { showToast } from '@/components/common/Toast'
import api from '@/services/api'

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
}

// ---- Code block renderer with copy button ----
function CodeBlock({ code, language }: { code: string; language?: string }) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="relative my-2 rounded-lg bg-[#0c0c14] border border-border/50 overflow-hidden group/code">
      <div className="flex items-center justify-between px-3 py-1.5 bg-[#0f0f1a] border-b border-border/30">
        <span className="text-[10px] text-muted-foreground/50 font-mono">
          {language || 'code'}
        </span>
        <button
          onClick={handleCopy}
          className="flex items-center gap-1 px-2 py-0.5 text-[10px] rounded text-muted-foreground hover:text-foreground hover:bg-secondary transition-all duration-200"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-success" />
              <span className="text-success">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="px-3 py-2 overflow-x-auto text-xs font-mono text-foreground/80 leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  )
}

// ---- Action button for AI-suggested actions ----
function ActionButton({ action, robotId, label }: { action: string; robotId: string; label: string }) {
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')

  const handleClick = async () => {
    setStatus('loading')
    try {
      await api.post('/ai/execute-action', { action, robotId })
      setStatus('success')
      setTimeout(() => setStatus('idle'), 3000)
    } catch {
      setStatus('error')
      setTimeout(() => setStatus('idle'), 3000)
    }
  }

  return (
    <button
      onClick={handleClick}
      disabled={status === 'loading' || status === 'success'}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-200 my-1 mr-1',
        status === 'success' ? 'bg-green-500/20 text-green-400 border border-green-500/30' :
        status === 'error' ? 'bg-red-500/20 text-red-400 border border-red-500/30' :
        status === 'loading' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' :
        'bg-primary/20 text-primary border border-primary/30 hover:bg-primary/30 cursor-pointer'
      )}
    >
      {status === 'loading' ? '...' : status === 'success' ? 'Done!' : status === 'error' ? 'Failed' : label}
    </button>
  )
}

// ---- Parse action tags from text and return text + action buttons ----
function parseActionTags(line: string): { cleanText: string; actions: { action: string; robotId: string; label: string }[] } {
  const actionRegex = /\[ACTION:([^:]+):([^:]+):([^\]]+)\]/g
  const actions: { action: string; robotId: string; label: string }[] = []
  let cleanText = line
  let match
  while ((match = actionRegex.exec(line)) !== null) {
    actions.push({ action: match[1], robotId: match[2], label: match[3] })
    cleanText = cleanText.replace(match[0], '')
  }
  return { cleanText: cleanText.trim(), actions }
}

// ---- Markdown-like renderer ----
function renderMessageContent(content: string) {
  // First, split out fenced code blocks (```...```)
  const segments = content.split(/(```[\s\S]*?```)/g)
  const topElements: React.ReactNode[] = []

  segments.forEach((segment, segIdx) => {
    // Fenced code block
    const fencedMatch = segment.match(/^```(\w*)\n?([\s\S]*?)```$/)
    if (fencedMatch) {
      topElements.push(
        <CodeBlock key={`code-${segIdx}`} code={fencedMatch[2].trimEnd()} language={fencedMatch[1] || undefined} />
      )
      return
    }

    // Regular text -- process line by line
    const lines = segment.split('\n')
    const elements: React.ReactNode[] = []

    let inTable = false
    let tableRows: string[][] = []

    const flushTable = () => {
      if (tableRows.length > 0) {
        const headerRow = tableRows[0]
        const dataRows = tableRows.slice(1).filter(
          (row) => !row.every((cell) => /^[-|:\s]+$/.test(cell))
        )
        elements.push(
          <div key={`table-${elements.length}`} className="my-2 overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr>
                  {headerRow.map((cell, i) => (
                    <th
                      key={i}
                      className="px-3 py-1.5 text-left font-semibold text-muted-foreground border-b border-border/50"
                    >
                      {cell.trim()}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {dataRows.map((row, ri) => (
                  <tr key={ri}>
                    {row.map((cell, ci) => (
                      <td
                        key={ci}
                        className="px-3 py-1 border-b border-border/30 text-foreground/80"
                      >
                        {renderInlineFormatting(cell.trim())}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
        tableRows = []
      }
      inTable = false
    }

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]

      // Table detection
      if (line.includes('|') && line.trim().startsWith('|')) {
        inTable = true
        const cells = line
          .split('|')
          .filter((_, idx, arr) => idx > 0 && idx < arr.length - 1)
        tableRows.push(cells)
        continue
      } else if (inTable) {
        flushTable()
      }

      // Empty line
      if (line.trim() === '') {
        elements.push(<div key={`${segIdx}-${i}`} className="h-2" />)
        continue
      }

      // Headers
      if (line.startsWith('**') && line.endsWith('**') && !line.includes('--') && line.length > 6) {
        elements.push(
          <p key={`${segIdx}-${i}`} className="font-semibold text-foreground mt-2 mb-1">
            {line.replace(/\*\*/g, '')}
          </p>
        )
        continue
      }

      // Bullet points
      if (line.trimStart().startsWith('- ')) {
        const indent = line.length - line.trimStart().length
        const { cleanText, actions } = parseActionTags(line.trimStart().slice(2))
        elements.push(
          <div
            key={`${segIdx}-${i}`}
            className="flex gap-2 py-0.5"
            style={{ paddingLeft: `${Math.max(0, indent / 2) * 12}px` }}
          >
            <span className="text-primary mt-1.5 shrink-0 h-1.5 w-1.5 rounded-full bg-primary/60 inline-block" />
            <span className="text-foreground/90 text-sm leading-relaxed">
              {renderInlineFormatting(cleanText)}
              {actions.map((a, ai) => (
                <ActionButton key={ai} action={a.action} robotId={a.robotId} label={a.label} />
              ))}
            </span>
          </div>
        )
        continue
      }

      // Numbered lists
      if (/^\d+\.\s/.test(line.trimStart())) {
        const numMatch = line.trimStart().match(/^(\d+)\.\s(.+)/)
        if (numMatch) {
          const { cleanText, actions } = parseActionTags(numMatch[2])
          elements.push(
            <div key={`${segIdx}-${i}`} className="flex gap-2 py-0.5">
              <span className="text-primary font-medium text-sm shrink-0 w-5 text-right">
                {numMatch[1]}.
              </span>
              <span className="text-foreground/90 text-sm leading-relaxed">
                {renderInlineFormatting(cleanText)}
                {actions.map((a, ai) => (
                  <ActionButton key={ai} action={a.action} robotId={a.robotId} label={a.label} />
                ))}
              </span>
            </div>
          )
          continue
        }
      }

      // Regular paragraph
      {
        const { cleanText, actions } = parseActionTags(line)
        elements.push(
          <p key={`${segIdx}-${i}`} className="text-foreground/90 text-sm leading-relaxed">
            {renderInlineFormatting(cleanText)}
            {actions.map((a, ai) => (
              <ActionButton key={ai} action={a.action} robotId={a.robotId} label={a.label} />
            ))}
          </p>
        )
      }
    }

    if (inTable) flushTable()

    if (elements.length > 0) {
      topElements.push(
        <div key={`text-${segIdx}`} className="space-y-0.5">{elements}</div>
      )
    }
  })

  return <div className="space-y-0.5">{topElements}</div>
}

function renderInlineFormatting(text: string): React.ReactNode {
  // Split by bold markers
  const parts = text.split(/(\*\*[^*]+\*\*)/)
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <span key={i} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </span>
      )
    }
    // Inline code
    const codeParts = part.split(/(`[^`]+`)/)
    if (codeParts.length > 1) {
      return codeParts.map((cp, j) => {
        if (cp.startsWith('`') && cp.endsWith('`')) {
          return (
            <code
              key={`${i}-${j}`}
              className="px-1.5 py-0.5 bg-background/60 rounded text-xs font-mono text-primary"
            >
              {cp.slice(1, -1)}
            </code>
          )
        }
        return <span key={`${i}-${j}`}>{cp}</span>
      })
    }
    return <span key={i}>{part}</span>
  })
}

// ---- Typing indicator with custom animation ----
function TypingIndicator() {
  return (
    <div className="flex items-start gap-3 py-3 animate-message-appear">
      <div className="h-8 w-8 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center shrink-0">
        <Bot className="h-4 w-4 text-primary" />
      </div>
      <div className="bg-secondary border border-border/50 rounded-2xl rounded-bl-sm px-4 py-3">
        <div className="flex items-center gap-1.5">
          <div className="h-2 w-2 rounded-full bg-primary/60 animate-typing-dot" />
          <div className="h-2 w-2 rounded-full bg-primary/60 animate-typing-dot-delay-1" />
          <div className="h-2 w-2 rounded-full bg-primary/60 animate-typing-dot-delay-2" />
        </div>
      </div>
    </div>
  )
}

// ---- Props ----
interface ChatInterfaceProps {
  externalMessage?: string | null
  onExternalMessageHandled?: () => void
}

export default function ChatInterface({
  externalMessage,
  onExternalMessageHandled,
}: ChatInterfaceProps) {
  const { messages: aiMessages, isLoading: isAILoading, sendMessage: sendAIMessage, clearConversation } = useAICopilot()

  // Convert hook messages to display format
  const displayMessages: ChatMessage[] = aiMessages.map((m, idx) => ({
    id: `msg-${idx}-${m.timestamp}`,
    role: m.role,
    content: m.content,
    timestamp: new Date(m.timestamp),
  }))

  const [inputValue, setInputValue] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [ratings, setRatings] = useState<Record<string, 'up' | 'down'>>({})
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Voice command hook
  const handleVoiceTranscript = useCallback(
    (transcript: string, executionResult?: VoiceExecutionResult) => {
      if (!transcript.trim()) return

      if (executionResult?.executionResult?.success) {
        // Action was executed! Show a special message in chat
        const execMsg = executionResult.executionResult.message
        const action = executionResult.parsed.action
        const confidence = Math.round(executionResult.parsed.confidence * 100)

        // Add user message (what they said)
        const prefix = `[Voice Command] ${transcript}`
        const responseText = `**Voice Command Executed**\n\n` +
          `- **Action:** ${action.replace(/_/g, ' ')}\n` +
          `- **Confidence:** ${confidence}%\n` +
          `- **Result:** ${execMsg}\n\n` +
          (executionResult.parsed.message ? `${executionResult.parsed.message}` : '')

        // Send as chat so it appears in the conversation, then inject the result
        sendAIMessage(prefix).catch(() => {})
      } else {
        // No action executed or failed — send as a regular chat message
        sendAIMessage(`[Voice] ${transcript}`).catch(() => {})
      }
    },
    [sendAIMessage]
  )

  const voice = useVoiceCommand(handleVoiceTranscript)

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [])

  useEffect(() => {
    scrollToBottom()
  }, [displayMessages, isAILoading, scrollToBottom])

  const sendMessage = useCallback(
    (text: string) => {
      if (!text.trim() || isAILoading) return
      setInputValue('')
      sendAIMessage(text.trim()).catch(() => {
        // Error already handled in hook
      })
    },
    [isAILoading, sendAIMessage]
  )

  // Handle external messages (from QuickQuestions)
  useEffect(() => {
    if (externalMessage) {
      sendMessage(externalMessage)
      onExternalMessageHandled?.()
    }
  }, [externalMessage, sendMessage, onExternalMessageHandled])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    sendMessage(inputValue)
  }

  const handleCopy = async (id: string, content: string) => {
    await navigator.clipboard.writeText(content)
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 2000)
  }

  const handleClear = () => {
    clearConversation()
    setRatings({})
  }

  const handleRate = (msgId: string, rating: 'up' | 'down') => {
    setRatings((prev) => {
      // Toggle off if same rating is clicked again
      if (prev[msgId] === rating) {
        const next = { ...prev }
        delete next[msgId]
        return next
      }
      return { ...prev, [msgId]: rating }
    })
    showToast('success', 'Thanks for feedback!', 2000)
  }

  const handleRegenerate = useCallback(async () => {
    if (isAILoading) return

    // Find the last user message
    const lastUserMsg = [...displayMessages].reverse().find((m) => m.role === 'user')
    if (!lastUserMsg) return

    // Find the last assistant message to mark as regenerating
    const lastAssistantMsg = [...displayMessages].reverse().find((m) => m.role === 'assistant')
    if (lastAssistantMsg) {
      setRegeneratingId(lastAssistantMsg.id)
    }

    // The useAICopilot hook appends messages, so we clear and resend conversation
    // We'll remove the last assistant message and resend the last user message
    try {
      await sendAIMessage(lastUserMsg.content)
    } catch {
      // Error handled in hook
    } finally {
      setRegeneratingId(null)
    }
  }, [isAILoading, displayMessages, sendAIMessage])

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }

  return (
    <div className="flex-1 flex flex-col bg-card border border-border rounded-lg overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-border bg-card">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center">
            <Sparkles className="h-4.5 w-4.5 text-primary" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-foreground">RoboOps AI Assistant</h3>
            <div className="flex items-center gap-1.5">
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  voice.isListening
                    ? 'bg-destructive animate-pulse'
                    : isAILoading
                      ? 'bg-warning animate-live-pulse'
                      : 'bg-success animate-live-pulse'
                )}
              />
              <p className="text-xs text-muted-foreground">
                {voice.isListening
                  ? 'Listening...'
                  : isAILoading
                    ? 'Analyzing...'
                    : 'Online -- Ready to assist'}
              </p>
            </div>
          </div>
        </div>
        <button
          onClick={handleClear}
          className={cn(
            'flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-all duration-200',
            'text-muted-foreground hover:text-foreground hover:bg-secondary hover:scale-[1.02]'
          )}
        >
          <Trash2 className="h-3.5 w-3.5" />
          Clear
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-1">
        {displayMessages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-center py-12 animate-fade-in">
            <div className="h-16 w-16 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center mb-4 animate-float">
              <Sparkles className="h-8 w-8 text-primary/60" />
            </div>
            <h3 className="text-lg font-semibold text-foreground mb-1 animate-slide-up">
              RoboOps AI Copilot
            </h3>
            <p className="text-sm text-muted-foreground max-w-md animate-slide-up" style={{ animationDelay: '50ms' }}>
              Ask me about fleet status, task failures, maintenance needs, or optimization
              suggestions. I have full access to your fleet telemetry and operational data.
            </p>
            {voice.isSupported && (
              <div className="flex items-center gap-2 mt-3 px-3 py-2 rounded-lg bg-primary/5 border border-primary/15 animate-slide-up" style={{ animationDelay: '100ms' }}>
                <Mic className="h-4 w-4 text-primary/60" />
                <p className="text-xs text-muted-foreground">
                  <span className="text-primary font-medium">Voice enabled</span> -- Click the mic button or try saying &quot;Send medication to Room 105&quot;
                </p>
              </div>
            )}
          </div>
        )}

        {displayMessages.map((msg, msgIndex) => (
          <div
            key={msg.id}
            className={cn(
              'flex gap-3 py-2 group animate-message-appear',
              msg.role === 'user' ? 'justify-end' : 'justify-start'
            )}
          >
            {msg.role === 'assistant' && (
              <div className="h-8 w-8 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center shrink-0 mt-0.5">
                <Bot className="h-4 w-4 text-primary" />
              </div>
            )}

            <div
              className={cn('max-w-[75%] relative', msg.role === 'user' ? 'order-1' : '')}
            >
              <div
                className={cn(
                  'px-4 py-3 text-sm transition-all duration-200',
                  msg.role === 'user'
                    ? 'bg-primary text-primary-foreground rounded-2xl rounded-br-sm hover:bg-primary/95'
                    : 'bg-secondary border border-border/50 text-foreground rounded-2xl rounded-bl-sm hover:border-border',
                  regeneratingId === msg.id && 'opacity-50'
                )}
              >
                {msg.role === 'assistant'
                  ? renderMessageContent(msg.content)
                  : msg.content}
              </div>

              <div
                className={cn(
                  'flex items-center gap-2 mt-1 px-1',
                  msg.role === 'user' ? 'justify-end' : 'justify-start'
                )}
              >
                <span className="text-[10px] text-muted-foreground/60">
                  {formatTime(msg.timestamp)}
                </span>
                {msg.role === 'assistant' && (
                  <>
                    {/* Copy full message */}
                    <button
                      onClick={() => handleCopy(msg.id, msg.content)}
                      className="opacity-0 group-hover:opacity-100 transition-all duration-200 p-0.5 rounded hover:bg-secondary hover:scale-110"
                      title="Copy message"
                    >
                      {copiedId === msg.id ? (
                        <Check className="h-3 w-3 text-success" />
                      ) : (
                        <Copy className="h-3 w-3 text-muted-foreground" />
                      )}
                    </button>

                    {/* Thumbs Up */}
                    <button
                      onClick={() => handleRate(msg.id, 'up')}
                      className={cn(
                        'opacity-0 group-hover:opacity-100 transition-all duration-200 p-0.5 rounded hover:bg-secondary hover:scale-110',
                        ratings[msg.id] === 'up' && 'opacity-100'
                      )}
                      title="Good response"
                    >
                      <ThumbsUp
                        className={cn(
                          'h-3 w-3',
                          ratings[msg.id] === 'up' ? 'text-success fill-success' : 'text-muted-foreground'
                        )}
                      />
                    </button>

                    {/* Thumbs Down */}
                    <button
                      onClick={() => handleRate(msg.id, 'down')}
                      className={cn(
                        'opacity-0 group-hover:opacity-100 transition-all duration-200 p-0.5 rounded hover:bg-secondary hover:scale-110',
                        ratings[msg.id] === 'down' && 'opacity-100'
                      )}
                      title="Poor response"
                    >
                      <ThumbsDown
                        className={cn(
                          'h-3 w-3',
                          ratings[msg.id] === 'down' ? 'text-destructive fill-destructive' : 'text-muted-foreground'
                        )}
                      />
                    </button>

                    {/* Regenerate - only on the last assistant message */}
                    {msgIndex === displayMessages.length - 1 && (
                      <button
                        onClick={handleRegenerate}
                        disabled={isAILoading}
                        className={cn(
                          'opacity-0 group-hover:opacity-100 transition-all duration-200 p-0.5 rounded hover:bg-secondary hover:scale-110',
                          isAILoading && 'cursor-not-allowed opacity-30'
                        )}
                        title="Regenerate response"
                      >
                        <RefreshCw
                          className={cn(
                            'h-3 w-3 text-muted-foreground',
                            isAILoading && 'animate-spin'
                          )}
                        />
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            {msg.role === 'user' && (
              <div className="h-8 w-8 rounded-full bg-primary/80 flex items-center justify-center shrink-0 mt-0.5">
                <User className="h-4 w-4 text-white" />
              </div>
            )}
          </div>
        ))}

        {isAILoading && <TypingIndicator />}
        <div ref={messagesEndRef} />
      </div>

      {/* Voice Listening Overlay */}
      {voice.isListening && (
        <div className="px-4 py-3 border-t border-primary/30 bg-primary/5 animate-fade-in">
          <div className="flex items-center gap-3">
            <div className="relative">
              <div className="h-10 w-10 rounded-full bg-primary/20 border-2 border-primary flex items-center justify-center animate-pulse">
                <Mic className="h-5 w-5 text-primary" />
              </div>
              {/* Ripple rings */}
              <div className="absolute inset-0 rounded-full border-2 border-primary/40 animate-ping" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground">Listening...</p>
              <p className="text-xs text-muted-foreground truncate">
                {voice.interimTranscript || voice.transcript || 'Speak your command...'}
              </p>
            </div>
            <button
              onClick={voice.stopListening}
              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-destructive/15 text-destructive border border-destructive/30 hover:bg-destructive/25 transition-all"
            >
              Stop
            </button>
          </div>
        </div>
      )}

      {/* Voice Error */}
      {voice.error && (
        <div className="px-4 py-2 border-t border-destructive/30 bg-destructive/5 flex items-center justify-between animate-fade-in">
          <p className="text-xs text-destructive">{voice.error}</p>
          <button
            onClick={voice.clearError}
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Input */}
      <form
        onSubmit={handleSubmit}
        className="px-4 py-3 border-t border-border bg-card/80"
      >
        <div className="flex items-center gap-2 bg-secondary border border-border rounded-xl px-4 py-2 focus-within:ring-1 focus-within:ring-primary/50 focus-within:border-primary/50 transition-all duration-200">
          {/* Voice Command Button */}
          {voice.isSupported && (
            <button
              type="button"
              onClick={voice.toggleListening}
              disabled={isAILoading}
              className={cn(
                'h-8 w-8 rounded-lg flex items-center justify-center transition-all duration-200 shrink-0',
                voice.isListening
                  ? 'bg-destructive/20 text-destructive border border-destructive/30 animate-pulse'
                  : isAILoading
                    ? 'text-muted-foreground/30 cursor-not-allowed'
                    : 'text-muted-foreground hover:text-primary hover:bg-primary/10 hover:scale-105'
              )}
              title={voice.isListening ? 'Stop listening' : 'Voice command (speak to control fleet)'}
            >
              {voice.isListening ? (
                <MicOff className="h-4 w-4" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </button>
          )}

          <input
            ref={inputRef}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder={voice.isListening ? 'Listening... speak your command' : 'Ask about fleet operations, diagnostics, optimization...'}
            className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none"
            disabled={isAILoading || voice.isListening}
          />
          <button
            type="submit"
            disabled={!inputValue.trim() || isAILoading || voice.isListening}
            className={cn(
              'h-8 w-8 rounded-lg flex items-center justify-center transition-all duration-200 shrink-0',
              inputValue.trim() && !isAILoading && !voice.isListening
                ? 'bg-primary text-white hover:bg-primary/90 hover:scale-105 shadow-sm shadow-primary/25'
                : 'text-muted-foreground/40 cursor-not-allowed'
            )}
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
        <div className="flex items-center justify-center gap-2 mt-1.5">
          {voice.isSupported && (
            <div className="flex items-center gap-1 text-[10px] text-muted-foreground/40">
              <Volume2 className="h-3 w-3" />
              <span>Voice enabled</span>
            </div>
          )}
          <p className="text-[10px] text-muted-foreground/40">
            AI-powered fleet intelligence -- responses are generated from real-time telemetry data
          </p>
        </div>
      </form>
    </div>
  )
}
