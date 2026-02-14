import { useState, useCallback } from 'react'
import {
  Camera,
  Eye,
  AlertTriangle,
  Shield,
  Navigation,
  ChevronDown,
  ChevronUp,
  Loader2,
  MapPin,
  Battery,
  Bot,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import api from '@/services/api'

interface VisionScene {
  robotId: string
  robotName: string
  location: string
  position: { x: number; y: number }
  nearbyRooms: string[]
  nearbyRobots: { name: string; distance: number; status: string }[]
  corridorProximity: boolean
  chargingStationNearby: boolean
  environmentDescription: string
  hazards: string[]
  timestamp: string
}

interface VisionAnalysisData {
  analysis: string
  obstacles: string[]
  hazards: string[]
  navigationAdvice: string
  overallRisk: 'low' | 'medium' | 'high'
}

interface VisionResult {
  scene: VisionScene
  analysis: VisionAnalysisData
}

const ROBOTS = [
  { id: 'bot-01', name: 'Atlas', color: 'from-blue-500/20 to-blue-600/10 border-blue-500/30' },
  { id: 'bot-02', name: 'Nova', color: 'from-purple-500/20 to-purple-600/10 border-purple-500/30' },
  { id: 'bot-03', name: 'Titan', color: 'from-amber-500/20 to-amber-600/10 border-amber-500/30' },
]

const riskColors = {
  low: 'text-success bg-success/10 border-success/30',
  medium: 'text-warning bg-warning/10 border-warning/30',
  high: 'text-destructive bg-destructive/10 border-destructive/30',
}

function SimulatedCameraView({ scene, robot }: { scene: VisionScene; robot: typeof ROBOTS[number] }) {
  // Generate a simple visual representation of the camera view
  return (
    <div className="relative w-full aspect-video bg-[#0a0a12] rounded-lg overflow-hidden border border-border/30">
      {/* Scanline effect */}
      <div className="absolute inset-0 pointer-events-none opacity-10"
        style={{
          background: 'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(255,255,255,0.03) 2px, rgba(255,255,255,0.03) 4px)',
        }}
      />

      {/* Camera HUD overlay */}
      <div className="absolute inset-0 p-3 flex flex-col justify-between">
        {/* Top bar */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-red-500/20 border border-red-500/40">
              <div className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" />
              <span className="text-[10px] font-mono text-red-400">REC</span>
            </div>
            <span className="text-[10px] font-mono text-white/60">{scene.robotName} CAM-01</span>
          </div>
          <span className="text-[10px] font-mono text-white/40">
            {new Date(scene.timestamp).toLocaleTimeString()}
          </span>
        </div>

        {/* Center - Simulated environment */}
        <div className="flex-1 flex items-center justify-center relative">
          {/* Grid floor */}
          <div className="absolute inset-x-0 bottom-8 h-24 opacity-20"
            style={{
              background: 'linear-gradient(rgba(59,130,246,0.3) 1px, transparent 1px), linear-gradient(90deg, rgba(59,130,246,0.3) 1px, transparent 1px)',
              backgroundSize: '20px 20px',
              transform: 'perspective(400px) rotateX(60deg)',
              transformOrigin: 'bottom',
            }}
          />

          {/* Location indicator */}
          <div className="text-center z-10">
            <MapPin className="h-5 w-5 text-primary mx-auto mb-1 animate-bounce" />
            <p className="text-xs font-mono text-white/80">{scene.location}</p>
            <p className="text-[10px] font-mono text-white/40">
              ({scene.position.x.toFixed(1)}, {scene.position.y.toFixed(1)})
            </p>
          </div>

          {/* Nearby robots */}
          {scene.nearbyRobots.map((nr, i) => (
            <div
              key={nr.name}
              className="absolute text-[9px] font-mono text-yellow-400/70 flex items-center gap-1"
              style={{
                top: `${30 + i * 20}%`,
                right: `${15 + i * 10}%`,
              }}
            >
              <Bot className="h-3 w-3" />
              <span>{nr.name} ({nr.distance.toFixed(1)}m)</span>
            </div>
          ))}

          {/* Hazard markers */}
          {scene.hazards.length > 0 && (
            <div className="absolute top-1/4 left-1/4 animate-pulse">
              <AlertTriangle className="h-4 w-4 text-yellow-400" />
            </div>
          )}
        </div>

        {/* Bottom HUD */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 text-[10px] font-mono text-white/50">
            <span className="flex items-center gap-1">
              <Navigation className="h-3 w-3" />
              {scene.corridorProximity ? 'CORRIDOR' : 'ROOM AREA'}
            </span>
            <span>{scene.nearbyRooms.length} rooms nearby</span>
          </div>
          {scene.chargingStationNearby && (
            <div className="flex items-center gap-1 text-[10px] font-mono text-green-400/70">
              <Battery className="h-3 w-3" />
              CHG NEARBY
            </div>
          )}
        </div>
      </div>

      {/* Corner brackets (camera frame) */}
      <div className="absolute top-2 left-2 w-4 h-4 border-t-2 border-l-2 border-white/20" />
      <div className="absolute top-2 right-2 w-4 h-4 border-t-2 border-r-2 border-white/20" />
      <div className="absolute bottom-2 left-2 w-4 h-4 border-b-2 border-l-2 border-white/20" />
      <div className="absolute bottom-2 right-2 w-4 h-4 border-b-2 border-r-2 border-white/20" />
    </div>
  )
}

function RobotVisionCard({ robot }: { robot: typeof ROBOTS[number] }) {
  const [result, setResult] = useState<VisionResult | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const analyzeVision = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const response = await api.post('/ai/analyze-vision', { robotId: robot.id })
      const data = response.data?.data ?? response.data
      setResult(data)
      setExpanded(true)
    } catch {
      setError('Failed to analyze camera feed')
    } finally {
      setIsLoading(false)
    }
  }, [robot.id])

  return (
    <div className={cn(
      'rounded-xl border bg-gradient-to-br transition-all duration-300',
      robot.color,
      expanded && 'ring-1 ring-primary/20'
    )}>
      {/* Header */}
      <div className="flex items-center justify-between p-3">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-lg bg-background/40 border border-border/30 flex items-center justify-center">
            <Camera className="h-4 w-4 text-foreground/70" />
          </div>
          <div>
            <h4 className="text-sm font-semibold text-foreground">{robot.name}</h4>
            <p className="text-[10px] text-muted-foreground">{robot.id} - Front Camera</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={analyzeVision}
            disabled={isLoading}
            className={cn(
              'flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-all duration-200',
              isLoading
                ? 'bg-primary/10 text-primary/50 cursor-not-allowed'
                : 'bg-primary/15 text-primary border border-primary/25 hover:bg-primary/25 hover:scale-[1.02]'
            )}
          >
            {isLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Eye className="h-3.5 w-3.5" />
            )}
            {isLoading ? 'Analyzing...' : result ? 'Re-analyze' : 'Analyze Feed'}
          </button>
          {result && (
            <button
              onClick={() => setExpanded(!expanded)}
              className="p-1.5 rounded-lg hover:bg-background/40 transition-all"
            >
              {expanded ? (
                <ChevronUp className="h-4 w-4 text-muted-foreground" />
              ) : (
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="px-3 pb-3">
          <p className="text-xs text-destructive">{error}</p>
        </div>
      )}

      {/* Expanded content */}
      {result && expanded && (
        <div className="px-3 pb-3 space-y-3 animate-fade-in">
          {/* Simulated camera view */}
          <SimulatedCameraView scene={result.scene} robot={robot} />

          {/* Risk badge */}
          <div className="flex items-center gap-2">
            <div className={cn(
              'flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border',
              riskColors[result.analysis.overallRisk]
            )}>
              <Shield className="h-3 w-3" />
              {result.analysis.overallRisk.toUpperCase()} RISK
            </div>
            <span className="text-[10px] text-muted-foreground">
              Last analyzed: {new Date(result.scene.timestamp).toLocaleTimeString()}
            </span>
          </div>

          {/* AI Analysis */}
          <div className="bg-background/40 rounded-lg p-3 border border-border/30">
            <h5 className="text-xs font-semibold text-foreground mb-1.5 flex items-center gap-1.5">
              <Eye className="h-3.5 w-3.5 text-primary" />
              AI Vision Analysis
            </h5>
            <p className="text-xs text-foreground/80 leading-relaxed">
              {result.analysis.analysis}
            </p>
          </div>

          {/* Obstacles */}
          {result.analysis.obstacles.length > 0 && (
            <div className="bg-background/40 rounded-lg p-3 border border-border/30">
              <h5 className="text-xs font-semibold text-foreground mb-1.5 flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 text-warning" />
                Detected Obstacles
              </h5>
              <ul className="space-y-1">
                {result.analysis.obstacles.map((obs, i) => (
                  <li key={i} className="text-xs text-foreground/70 flex items-start gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-warning/60 mt-1.5 shrink-0" />
                    {obs}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Hazards */}
          {result.analysis.hazards.length > 0 && (
            <div className="bg-destructive/5 rounded-lg p-3 border border-destructive/20">
              <h5 className="text-xs font-semibold text-foreground mb-1.5 flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 text-destructive" />
                Hazards
              </h5>
              <ul className="space-y-1">
                {result.analysis.hazards.map((haz, i) => (
                  <li key={i} className="text-xs text-foreground/70 flex items-start gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-destructive/60 mt-1.5 shrink-0" />
                    {haz}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Navigation advice */}
          <div className="bg-background/40 rounded-lg p-3 border border-border/30">
            <h5 className="text-xs font-semibold text-foreground mb-1.5 flex items-center gap-1.5">
              <Navigation className="h-3.5 w-3.5 text-info" />
              Navigation Advice
            </h5>
            <p className="text-xs text-foreground/80 leading-relaxed">
              {result.analysis.navigationAdvice}
            </p>
          </div>

          {/* Scene details */}
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-background/30 rounded-lg p-2 border border-border/20">
              <p className="text-[10px] text-muted-foreground mb-0.5">Location</p>
              <p className="text-xs font-medium text-foreground">{result.scene.location}</p>
            </div>
            <div className="bg-background/30 rounded-lg p-2 border border-border/20">
              <p className="text-[10px] text-muted-foreground mb-0.5">Nearby Rooms</p>
              <p className="text-xs font-medium text-foreground">
                {result.scene.nearbyRooms.length > 0 ? result.scene.nearbyRooms.slice(0, 3).join(', ') : 'None'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default function VisionAnalysis() {
  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Camera className="h-5 w-5 text-primary" />
          <div>
            <h3 className="text-sm font-semibold text-foreground">Robot Camera Feeds</h3>
            <p className="text-[10px] text-muted-foreground">AI-powered visual analysis of robot environments</p>
          </div>
        </div>
      </div>

      {/* Robot camera cards */}
      <div className="space-y-3">
        {ROBOTS.map((robot) => (
          <RobotVisionCard key={robot.id} robot={robot} />
        ))}
      </div>

      {/* Info */}
      <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-primary/5 border border-primary/15">
        <Eye className="h-3.5 w-3.5 text-primary/60 shrink-0" />
        <p className="text-[10px] text-muted-foreground">
          Vision analysis uses <span className="text-primary font-medium">Gemini multimodal AI</span> to interpret simulated camera data, detect obstacles, assess hazards, and provide navigation recommendations.
        </p>
      </div>
    </div>
  )
}
