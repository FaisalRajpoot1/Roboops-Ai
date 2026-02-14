import { useState, useCallback } from 'react'
import {
  Sparkles,
  MessageSquare,
  ScrollText,
  Lightbulb,
  Camera,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import ChatInterface from '@/components/ai-copilot/ChatInterface'
import QuickQuestions from '@/components/ai-copilot/QuickQuestions'
import SuggestionsPanel from '@/components/ai-copilot/SuggestionsPanel'
import DecisionLog from '@/components/ai-copilot/DecisionLog'
import DecisionStats from '@/components/ai-copilot/DecisionStats'
import VisionAnalysis from '@/components/ai-copilot/VisionAnalysis'

// ── Tab definition ────────────────────────────────────────────────────────

type TabId = 'chat' | 'vision' | 'decisions' | 'insights'

const TABS: { id: TabId; label: string; icon: typeof MessageSquare }[] = [
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'vision', label: 'Vision', icon: Camera },
  { id: 'decisions', label: 'Decision Log', icon: ScrollText },
  { id: 'insights', label: 'Insights', icon: Lightbulb },
]

// ── Main Component ────────────────────────────────────────────────────────

export default function AICopilot() {
  const [externalMessage, setExternalMessage] = useState<string | null>(null)
  const [isTyping, setIsTyping] = useState(false)
  const [activeTab, setActiveTab] = useState<TabId>('chat')

  const handleQuestionClick = useCallback((question: string) => {
    setExternalMessage(question)
    // Switch to chat tab when a question is clicked
    setActiveTab('chat')
  }, [])

  const handleExternalMessageHandled = useCallback(() => {
    setExternalMessage(null)
    setIsTyping(true)
    setTimeout(() => setIsTyping(false), 1600)
  }, [])

  return (
    <div className="h-[calc(100vh-8rem)] flex flex-col animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-primary/15 border border-primary/25 flex items-center justify-center">
            <Sparkles className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">AI Copilot</h1>
            <p className="text-sm text-muted-foreground">
              Intelligent assistant for fleet operations and diagnostics
            </p>
          </div>
        </div>

        {/* Tab switcher */}
        <div className="flex items-center gap-1 p-1 rounded-lg bg-secondary/60 border border-border/50">
          {TABS.map((tab) => {
            const Icon = tab.icon
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-all duration-200',
                  activeTab === tab.id
                    ? 'bg-primary/15 text-primary border border-primary/25 shadow-sm'
                    : 'text-muted-foreground hover:text-foreground hover:bg-secondary/80 border border-transparent'
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Tab Content */}
      <div className="flex-1 min-h-0">
        {/* ── Chat Tab ── */}
        {activeTab === 'chat' && (
          <div className="h-full flex gap-5 animate-fade-in">
            {/* Left: Chat + Quick Questions */}
            <div className="flex-1 flex flex-col min-w-0">
              <ChatInterface
                externalMessage={externalMessage}
                onExternalMessageHandled={handleExternalMessageHandled}
              />
              <QuickQuestions onQuestionClick={handleQuestionClick} disabled={isTyping} />
            </div>

            {/* Right: Suggestions Panel */}
            <div className="w-80 shrink-0 hidden lg:block">
              <SuggestionsPanel />
            </div>
          </div>
        )}

        {/* ── Vision Tab ── */}
        {activeTab === 'vision' && (
          <div className="h-full flex gap-5 animate-fade-in">
            <div className="flex-1 overflow-y-auto min-w-0">
              <VisionAnalysis />
            </div>
            <div className="w-80 shrink-0 hidden lg:block">
              <SuggestionsPanel />
            </div>
          </div>
        )}

        {/* ── Decision Log Tab ── */}
        {activeTab === 'decisions' && (
          <div className="h-full animate-fade-in">
            <DecisionLog />
          </div>
        )}

        {/* ── Insights Tab ── */}
        {activeTab === 'insights' && (
          <div className="h-full flex gap-5 animate-fade-in">
            {/* Left: Decision Stats */}
            <div className="flex-1 overflow-y-auto min-w-0 space-y-5">
              <DecisionStats />
            </div>

            {/* Right: Suggestions Panel */}
            <div className="w-80 shrink-0 hidden lg:block">
              <SuggestionsPanel />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
