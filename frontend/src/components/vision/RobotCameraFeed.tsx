import { useState, useEffect, useCallback } from 'react'
import { Camera, AlertTriangle, Shield, Navigation, RefreshCw, Loader2, Eye } from 'lucide-react'
import api from '@/services/api'

interface VisionAnalysis {
  analysis: string
  obstacles: string[]
  hazards: string[]
  navigationAdvice: string
  overallRisk: 'low' | 'medium' | 'high'
}

interface SceneData {
  robotId: string
  robotName: string
  location: string
  position: { x: number; y: number }
  nearbyRooms: string[]
  nearbyRobots: { name: string; distance: number; status: string }[]
  corridorProximity: boolean
  chargingStationNearby: boolean
  hazards: string[]
  timestamp: string
}

interface Props {
  robotId: string
  robotName: string
  compact?: boolean
}

const RISK_STYLES = {
  low: { bg: 'bg-green-500/10', border: 'border-green-500/20', text: 'text-green-400', label: 'Low Risk' },
  medium: { bg: 'bg-yellow-500/10', border: 'border-yellow-500/20', text: 'text-yellow-400', label: 'Medium Risk' },
  high: { bg: 'bg-red-500/10', border: 'border-red-500/20', text: 'text-red-400', label: 'High Risk' },
}

export default function RobotCameraFeed({ robotId, robotName, compact = false }: Props) {
  const [scene, setScene] = useState<SceneData | null>(null)
  const [analysis, setAnalysis] = useState<VisionAnalysis | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchVision = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.post('/ai/analyze-vision', { robotId })
      const data = res.data?.data ?? res.data
      setScene(data.scene)
      setAnalysis(data.analysis)
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to load camera feed')
    } finally {
      setLoading(false)
    }
  }, [robotId])

  useEffect(() => {
    fetchVision()
    const interval = setInterval(fetchVision, 10000) // Auto-refresh every 10s
    return () => clearInterval(interval)
  }, [fetchVision])

  const riskStyle = analysis ? RISK_STYLES[analysis.overallRisk] : RISK_STYLES.low

  if (compact) {
    return (
      <div className="bg-secondary/50 rounded-lg p-3 border border-border">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-primary" />
            <span className="text-xs font-medium text-foreground">{robotName}</span>
          </div>
          {analysis && (
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${riskStyle.bg} ${riskStyle.text}`}>
              {riskStyle.label}
            </span>
          )}
        </div>
        {loading && !analysis ? (
          <div className="flex items-center gap-2 py-2">
            <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />
            <span className="text-xs text-muted-foreground">Analyzing...</span>
          </div>
        ) : analysis ? (
          <p className="text-xs text-muted-foreground line-clamp-2">{analysis.analysis}</p>
        ) : error ? (
          <p className="text-xs text-red-400">{error}</p>
        ) : null}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Camera Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Camera className="h-5 w-5 text-primary" />
          <h3 className="text-sm font-semibold text-foreground">Camera Feed - {robotName}</h3>
        </div>
        <div className="flex items-center gap-2">
          {analysis && (
            <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${riskStyle.bg} ${riskStyle.text} border ${riskStyle.border}`}>
              {riskStyle.label}
            </span>
          )}
          <button
            onClick={fetchVision}
            disabled={loading}
            className="p-1.5 rounded-lg hover:bg-secondary text-muted-foreground transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Simulated Camera View */}
      <div className={`relative rounded-lg overflow-hidden border ${riskStyle.border} bg-gray-900 aspect-video`}>
        {/* SVG Simulated View */}
        <svg viewBox="0 0 400 225" className="w-full h-full" xmlns="http://www.w3.org/2000/svg">
          {/* Background gradient */}
          <defs>
            <linearGradient id={`floor-${robotId}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#1a1a2e" />
              <stop offset="100%" stopColor="#0f0f1a" />
            </linearGradient>
            <linearGradient id={`wall-${robotId}`} x1="0%" y1="100%" x2="0%" y2="0%">
              <stop offset="0%" stopColor="#1e293b" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
          </defs>

          {/* Walls */}
          <rect x="0" y="0" width="400" height="120" fill={`url(#wall-${robotId})`} />

          {/* Floor */}
          <rect x="0" y="120" width="400" height="105" fill={`url(#floor-${robotId})`} />

          {/* Floor grid lines (perspective) */}
          {[140, 155, 175, 200].map((y, i) => (
            <line key={`h-${i}`} x1="0" y1={y} x2="400" y2={y} stroke="#1e293b" strokeWidth="0.5" />
          ))}
          {[50, 100, 150, 200, 250, 300, 350].map((x, i) => (
            <line key={`v-${i}`} x1={x} y1={120} x2={x + (x > 200 ? 20 : -20)} y2={225} stroke="#1e293b" strokeWidth="0.5" />
          ))}

          {/* Corridor walls */}
          <rect x="0" y="100" width="10" height="125" fill="#1e293b" />
          <rect x="390" y="100" width="10" height="125" fill="#1e293b" />

          {/* Ceiling lights */}
          {[80, 200, 320].map((x, i) => (
            <g key={`light-${i}`}>
              <rect x={x - 15} y={20} width={30} height={4} fill="#334155" rx="2" />
              <rect x={x - 10} y={24} width={20} height={2} fill="#475569" opacity="0.5" />
            </g>
          ))}

          {/* Door frames */}
          {scene?.nearbyRooms.slice(0, 3).map((room, i) => {
            const xPos = 60 + i * 130
            return (
              <g key={`door-${i}`}>
                <rect x={xPos} y={50} width={50} height={70} fill="#0f172a" stroke="#334155" strokeWidth="1" rx="2" />
                <circle cx={xPos + 42} cy={85} r={2} fill="#475569" />
                <text x={xPos + 25} y={45} textAnchor="middle" fill="#64748b" fontSize="8" fontFamily="monospace">{room}</text>
              </g>
            )
          })}

          {/* Nearby robots */}
          {scene?.nearbyRobots.slice(0, 2).map((bot, i) => {
            const xPos = 120 + i * 160
            const yPos = 160 + i * 15
            const botColor = bot.status === 'active' ? '#22c55e' : bot.status === 'charging' ? '#3b82f6' : '#eab308'
            return (
              <g key={`bot-${i}`}>
                <rect x={xPos - 8} y={yPos - 15} width={16} height={20} fill={botColor} opacity="0.6" rx="3" />
                <circle cx={xPos} cy={yPos - 20} r={5} fill={botColor} opacity="0.8" />
                <text x={xPos} y={yPos + 10} textAnchor="middle" fill="#94a3b8" fontSize="7" fontFamily="monospace">{bot.name}</text>
              </g>
            )
          })}

          {/* Hazard indicators */}
          {scene?.hazards.map((_, i) => (
            <g key={`hazard-${i}`}>
              <circle cx={50 + i * 100} cy={170} r={8} fill="#ef4444" opacity="0.2">
                <animate attributeName="r" values="8;12;8" dur="2s" repeatCount="indefinite" />
              </circle>
              <circle cx={50 + i * 100} cy={170} r={4} fill="#ef4444" opacity="0.6" />
            </g>
          ))}

          {/* HUD overlay */}
          <rect x="10" y="5" width={120} height={16} fill="#000" opacity="0.5" rx="3" />
          <text x="15" y="16" fill="#22c55e" fontSize="9" fontFamily="monospace">
            CAM: {robotName}
          </text>

          <rect x="270" y="5" width={120} height={16} fill="#000" opacity="0.5" rx="3" />
          <text x="275" y="16" fill="#94a3b8" fontSize="9" fontFamily="monospace">
            {scene?.location || 'Loading...'}
          </text>

          {/* Timestamp */}
          <rect x="10" y="205" width={100} height={14} fill="#000" opacity="0.5" rx="3" />
          <text x="15" y="215" fill="#64748b" fontSize="8" fontFamily="monospace">
            {new Date().toLocaleTimeString()}
          </text>

          {/* Recording indicator */}
          <circle cx="380" cy="12" r={4} fill="#ef4444">
            <animate attributeName="opacity" values="1;0.3;1" dur="1.5s" repeatCount="indefinite" />
          </circle>
        </svg>

        {/* Loading overlay */}
        {loading && !analysis && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/50">
            <Loader2 className="h-6 w-6 text-primary animate-spin" />
          </div>
        )}
      </div>

      {/* Analysis Results */}
      {analysis && (
        <div className="space-y-3">
          {/* Analysis summary */}
          <div className="bg-secondary/50 rounded-lg p-3 border border-border">
            <div className="flex items-center gap-2 mb-1.5">
              <Eye className="h-3.5 w-3.5 text-primary" />
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">AI Analysis</span>
            </div>
            <p className="text-sm text-foreground">{analysis.analysis}</p>
          </div>

          {/* Obstacles & Hazards */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-secondary/50 rounded-lg p-3 border border-border">
              <div className="flex items-center gap-1.5 mb-2">
                <Shield className="h-3.5 w-3.5 text-yellow-400" />
                <span className="text-xs font-medium text-muted-foreground uppercase">Obstacles</span>
              </div>
              <ul className="space-y-1">
                {analysis.obstacles.map((obs, i) => (
                  <li key={i} className="text-xs text-foreground flex items-start gap-1.5">
                    <span className="h-1 w-1 rounded-full bg-yellow-400 mt-1.5 shrink-0" />
                    {obs}
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-secondary/50 rounded-lg p-3 border border-border">
              <div className="flex items-center gap-1.5 mb-2">
                <AlertTriangle className="h-3.5 w-3.5 text-red-400" />
                <span className="text-xs font-medium text-muted-foreground uppercase">Hazards</span>
              </div>
              <ul className="space-y-1">
                {analysis.hazards.map((haz, i) => (
                  <li key={i} className="text-xs text-foreground flex items-start gap-1.5">
                    <span className="h-1 w-1 rounded-full bg-red-400 mt-1.5 shrink-0" />
                    {haz}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Navigation Advice */}
          <div className="bg-secondary/50 rounded-lg p-3 border border-border">
            <div className="flex items-center gap-1.5 mb-1.5">
              <Navigation className="h-3.5 w-3.5 text-blue-400" />
              <span className="text-xs font-medium text-muted-foreground uppercase">Navigation Advice</span>
            </div>
            <p className="text-sm text-foreground">{analysis.navigationAdvice}</p>
          </div>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3">
          <p className="text-sm text-red-400">{error}</p>
        </div>
      )}
    </div>
  )
}
