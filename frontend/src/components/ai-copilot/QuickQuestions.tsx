import {
  Activity,
  AlertTriangle,
  Wrench,
  TrendingUp,
  BarChart3,
  Clock,
  Bug,
  ArrowLeftRight,
  Zap,
  Package,
  BatteryCharging,
  OctagonX,
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface QuickQuestion {
  id: string
  text: string
  icon: React.ReactNode
  category: 'status' | 'analysis' | 'optimization' | 'prediction' | 'action'
}

const questions: QuickQuestion[] = [
  {
    id: 'q1',
    text: "What's the fleet status right now?",
    icon: <Activity className="h-3.5 w-3.5" />,
    category: 'status',
  },
  {
    id: 'q2',
    text: 'Why did the last task fail?',
    icon: <AlertTriangle className="h-3.5 w-3.5" />,
    category: 'analysis',
  },
  {
    id: 'q3',
    text: 'Which robot needs maintenance?',
    icon: <Wrench className="h-3.5 w-3.5" />,
    category: 'status',
  },
  {
    id: 'q4',
    text: 'How can we improve efficiency?',
    icon: <TrendingUp className="h-3.5 w-3.5" />,
    category: 'optimization',
  },
  {
    id: 'q5',
    text: "Show today's performance summary",
    icon: <BarChart3 className="h-3.5 w-3.5" />,
    category: 'analysis',
  },
  {
    id: 'q6',
    text: "Predict tomorrow's peak hours",
    icon: <Clock className="h-3.5 w-3.5" />,
    category: 'prediction',
  },
  {
    id: 'q7',
    text: 'Analyze recent errors',
    icon: <Bug className="h-3.5 w-3.5" />,
    category: 'analysis',
  },
  {
    id: 'q8',
    text: 'Compare this week vs last week',
    icon: <ArrowLeftRight className="h-3.5 w-3.5" />,
    category: 'analysis',
  },
]

const actionCommands: QuickQuestion[] = [
  {
    id: 'a1',
    text: 'Create urgent medication delivery to Room 105',
    icon: <Package className="h-3.5 w-3.5" />,
    category: 'action',
  },
  {
    id: 'a2',
    text: 'Send Atlas to charging station',
    icon: <BatteryCharging className="h-3.5 w-3.5" />,
    category: 'action',
  },
  {
    id: 'a3',
    text: 'Emergency stop all robots',
    icon: <OctagonX className="h-3.5 w-3.5" />,
    category: 'action',
  },
  {
    id: 'a4',
    text: 'Resume all robots',
    icon: <Zap className="h-3.5 w-3.5" />,
    category: 'action',
  },
]

const categoryColors: Record<string, string> = {
  status: 'border-info/30 hover:border-info/60 hover:bg-info/5 text-info',
  analysis: 'border-warning/30 hover:border-warning/60 hover:bg-warning/5 text-warning',
  optimization:
    'border-success/30 hover:border-success/60 hover:bg-success/5 text-success',
  prediction:
    'border-purple-500/30 hover:border-purple-500/60 hover:bg-purple-500/5 text-purple-400',
  action:
    'border-primary/30 hover:border-primary/60 hover:bg-primary/5 text-primary',
}

interface QuickQuestionsProps {
  onQuestionClick: (question: string) => void
  disabled?: boolean
}

export default function QuickQuestions({ onQuestionClick, disabled }: QuickQuestionsProps) {
  return (
    <div className="py-3 space-y-3">
      {/* Quick Action Commands */}
      <div>
        <div className="flex items-center gap-2 mb-2.5 px-1">
          <Zap className="h-3 w-3 text-primary" />
          <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Quick Actions
          </span>
          <span className="text-[10px] text-primary/60 bg-primary/10 px-1.5 py-0.5 rounded-full">
            Executes on fleet
          </span>
          <div className="flex-1 h-px bg-border/50" />
        </div>
        <div className="flex flex-wrap gap-2">
          {actionCommands.map((q) => (
            <button
              key={q.id}
              onClick={() => onQuestionClick(q.text)}
              disabled={disabled}
              className={cn(
                'flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border transition-all duration-200',
                'bg-transparent disabled:opacity-40 disabled:cursor-not-allowed',
                categoryColors[q.category]
              )}
            >
              {q.icon}
              <span className="text-foreground/80">{q.text}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Quick Prompts */}
      <div>
        <div className="flex items-center gap-2 mb-2.5 px-1">
          <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Quick Prompts
          </span>
          <div className="flex-1 h-px bg-border/50" />
        </div>
        <div className="flex flex-wrap gap-2">
          {questions.map((q) => (
            <button
              key={q.id}
              onClick={() => onQuestionClick(q.text)}
              disabled={disabled}
              className={cn(
                'flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border transition-all duration-200',
                'bg-transparent disabled:opacity-40 disabled:cursor-not-allowed',
                categoryColors[q.category]
              )}
            >
              {q.icon}
              <span className="text-foreground/80">{q.text}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
