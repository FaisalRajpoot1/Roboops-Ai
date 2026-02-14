import { useState } from 'react'
import { Brain, Send, Loader2, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'
import api from '@/services/api'
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from 'recharts'

interface ChartDataItem {
  label: string
  value: number
  color: string
}

interface QueryResult {
  answer: string
  chartData?: {
    type: 'bar' | 'line' | 'pie'
    title: string
    data: ChartDataItem[]
  }
  model: 'gemini' | 'mock'
}

const SUGGESTED_QUESTIONS = [
  'Which robot completed the most tasks?',
  "What's the average delivery time?",
  'Show task distribution by type',
  'Battery status across fleet',
  'What is the success rate?',
  'Who is the busiest robot?',
]

function renderInlineFormatting(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g)
  return parts.map((part, i) => {
    const boldMatch = part.match(/^\*\*(.+)\*\*$/)
    if (boldMatch) return <strong key={i} className="font-semibold text-foreground">{boldMatch[1]}</strong>
    return <span key={i}>{part}</span>
  })
}

function renderChart(chartData: QueryResult['chartData']) {
  if (!chartData || !chartData.data || chartData.data.length === 0) return null

  const { type, title, data } = chartData

  return (
    <div className="mt-4 rounded-xl border border-border bg-card/50 p-4">
      <h4 className="mb-3 text-sm font-semibold text-foreground">{title}</h4>
      <ResponsiveContainer width="100%" height={250}>
        {type === 'bar' ? (
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
            <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 12 }} />
            <YAxis tick={{ fill: '#94a3b8', fontSize: 12 }} />
            <Tooltip contentStyle={{ backgroundColor: '#1e1e2e', border: '1px solid #333', borderRadius: 8 }} />
            <Bar dataKey="value" radius={[4, 4, 0, 0]}>
              {data.map((entry, index) => (
                <Cell key={index} fill={entry.color} />
              ))}
            </Bar>
          </BarChart>
        ) : type === 'line' ? (
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
            <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 12 }} />
            <YAxis tick={{ fill: '#94a3b8', fontSize: 12 }} />
            <Tooltip contentStyle={{ backgroundColor: '#1e1e2e', border: '1px solid #333', borderRadius: 8 }} />
            <Line type="monotone" dataKey="value" stroke="#3b82f6" strokeWidth={2} dot={{ fill: '#3b82f6', r: 4 }} />
          </LineChart>
        ) : (
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="label"
              cx="50%"
              cy="50%"
              outerRadius={90}
              label={({ name, percent }: any) => `${name} ${(percent * 100).toFixed(0)}%`}
            >
              {data.map((entry, index) => (
                <Cell key={index} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip contentStyle={{ backgroundColor: '#1e1e2e', border: '1px solid #333', borderRadius: 8 }} />
            <Legend />
          </PieChart>
        )}
      </ResponsiveContainer>
    </div>
  )
}

export default function AnalyticsQuery() {
  const [question, setQuestion] = useState('')
  const [result, setResult] = useState<QueryResult | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [, setHistory] = useState<{ question: string; result: QueryResult }[]>([])

  const handleQuery = async (q?: string) => {
    const queryText = q || question
    if (!queryText.trim()) return

    setIsLoading(true)
    try {
      const res = await api.post('/analytics/query', { question: queryText.trim() })
      const data = res.data?.data ?? res.data
      setResult(data)
      setHistory(prev => [{ question: queryText, result: data }, ...prev].slice(0, 10))
    } catch {
      setResult({ answer: 'Failed to process query. Please try again.', model: 'mock' })
    } finally {
      setIsLoading(false)
      if (!q) setQuestion('')
    }
  }

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="mb-4 flex items-center gap-2">
        <Brain className="h-5 w-5 text-primary" />
        <h3 className="text-base font-semibold text-foreground">AI Analytics Query</h3>
        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
          Gemini-powered
        </span>
      </div>

      {/* Search input */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleQuery()}
            placeholder="Ask about fleet performance, robot stats, task distribution..."
            className="h-10 w-full rounded-lg border border-border bg-secondary pl-4 pr-4 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30"
            disabled={isLoading}
          />
        </div>
        <button
          onClick={() => handleQuery()}
          disabled={isLoading || !question.trim()}
          className="flex h-10 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
        >
          {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          Ask
        </button>
      </div>

      {/* Suggested questions */}
      <div className="mt-3 flex flex-wrap gap-2">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            onClick={() => { setQuestion(q); handleQuery(q) }}
            disabled={isLoading}
            className="rounded-full border border-border bg-secondary/50 px-3 py-1 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground disabled:opacity-50"
          >
            <Sparkles className="mr-1 inline h-3 w-3" />
            {q}
          </button>
        ))}
      </div>

      {/* Result */}
      {result && (
        <div className="mt-4 rounded-lg border border-border bg-secondary/30 p-4">
          <div className="flex items-center gap-2 mb-2">
            <Brain className="h-4 w-4 text-primary" />
            <span className="text-xs text-muted-foreground">
              Powered by {result.model === 'gemini' ? 'Gemini AI' : 'Fleet Analytics Engine'}
            </span>
          </div>
          <div className="text-sm text-foreground leading-relaxed">
            {result.answer.split('\n').map((line, i) => (
              <p key={i} className={cn(line.trim() === '' ? 'h-2' : 'mb-1')}>
                {renderInlineFormatting(line)}
              </p>
            ))}
          </div>
          {renderChart(result.chartData)}
        </div>
      )}
    </div>
  )
}
