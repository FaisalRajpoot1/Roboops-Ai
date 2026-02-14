import { useState, useEffect, useRef, useCallback } from 'react'
import { X, Play, Pause, SkipBack, FastForward, Loader2, MapPin } from 'lucide-react'
import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls, Grid, Text, Line } from '@react-three/drei'
import * as THREE from 'three'
import api from '@/services/api'

interface PositionEntry {
  timestamp: string
  position: { x: number; y: number; z: number }
  battery: number
  speed: number
}

interface ReplayData {
  task: {
    id: string
    type: string
    pickupLocation: string
    deliveryLocation: string
    assignedRobotName: string | null
  }
  positions: PositionEntry[]
}

interface Props {
  taskId: string
  isOpen: boolean
  onClose: () => void
}

function ReplayRobot({ position, color }: { position: [number, number, number]; color: string }) {
  const ref = useRef<THREE.Group>(null)

  useFrame((state) => {
    if (ref.current) {
      ref.current.position.y = Math.sin(state.clock.elapsedTime * 2) * 0.05 + 0.4
    }
  })

  return (
    <group ref={ref} position={position}>
      {/* Body */}
      <mesh position={[0, 0, 0]}>
        <cylinderGeometry args={[0.25, 0.3, 0.35, 16]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.3} metalness={0.5} roughness={0.35} />
      </mesh>
      {/* Head */}
      <mesh position={[0, 0.3, 0]}>
        <sphereGeometry args={[0.15, 16, 12]} />
        <meshStandardMaterial color="#0f172a" metalness={0.3} roughness={0.6} transparent opacity={0.85} />
      </mesh>
      {/* Antenna */}
      <mesh position={[0, 0.5, 0]}>
        <sphereGeometry args={[0.04, 8, 8]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.5} />
      </mesh>
      {/* Glow ring */}
      <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.35, 0.45, 32]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.8} transparent opacity={0.4} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

function PathTrail({ points, color }: { points: [number, number, number][]; color: string }) {
  if (points.length < 2) return null

  return (
    <Line
      points={points}
      color={color}
      lineWidth={2}
      dashed
      dashScale={5}
      dashSize={0.5}
      dashOffset={0}
    />
  )
}

function ReplayScene({ positions, currentIndex, pathColor }: {
  positions: PositionEntry[]
  currentIndex: number
  pathColor: string
}) {
  const currentPos = positions[currentIndex]
  if (!currentPos) return null

  const robotPos: [number, number, number] = [
    currentPos.position.x * 0.8,
    0.4,
    currentPos.position.y * 0.8,
  ]

  // Build path points up to current index
  const pathPoints: [number, number, number][] = positions
    .slice(0, currentIndex + 1)
    .map(p => [p.position.x * 0.8, 0.05, p.position.y * 0.8])

  // Full path (semi-transparent)
  const fullPathPoints: [number, number, number][] = positions
    .map(p => [p.position.x * 0.8, 0.03, p.position.y * 0.8])

  return (
    <>
      {/* Full path (ghost) */}
      {fullPathPoints.length >= 2 && (
        <Line
          points={fullPathPoints}
          color="#334155"
          lineWidth={1}
          dashed
          dashScale={10}
          dashSize={0.3}
          dashOffset={0}
        />
      )}

      {/* Traveled path */}
      <PathTrail points={pathPoints} color={pathColor} />

      {/* Start marker */}
      {positions.length > 0 && (
        <group position={[positions[0].position.x * 0.8, 0.1, positions[0].position.y * 0.8]}>
          <mesh>
            <cylinderGeometry args={[0.15, 0.15, 0.2, 16]} />
            <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={0.5} />
          </mesh>
          <Text position={[0, 0.4, 0]} fontSize={0.2} color="#22c55e" anchorX="center" font={undefined}>
            START
          </Text>
        </group>
      )}

      {/* End marker */}
      {positions.length > 1 && (
        <group position={[positions[positions.length - 1].position.x * 0.8, 0.1, positions[positions.length - 1].position.y * 0.8]}>
          <mesh>
            <cylinderGeometry args={[0.15, 0.15, 0.2, 16]} />
            <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={0.5} />
          </mesh>
          <Text position={[0, 0.4, 0]} fontSize={0.2} color="#ef4444" anchorX="center" font={undefined}>
            END
          </Text>
        </group>
      )}

      {/* Robot at current position */}
      <ReplayRobot position={robotPos} color={pathColor} />

      {/* Grid */}
      <Grid
        args={[50, 30]}
        position={[20, 0, 12]}
        cellSize={1}
        cellThickness={0.3}
        cellColor="#1a1a2e"
        sectionSize={5}
        sectionThickness={0.5}
        sectionColor="#1e293b"
        fadeDistance={80}
        infiniteGrid={false}
      />

      {/* Lights */}
      <ambientLight intensity={0.4} />
      <directionalLight position={[20, 30, 10]} intensity={0.8} />
      <pointLight position={[robotPos[0], 3, robotPos[2]]} intensity={0.5} color={pathColor} />
    </>
  )
}

export default function PathReplayViewer({ taskId, isOpen, onClose }: Props) {
  const [replayData, setReplayData] = useState<ReplayData | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const fetchReplay = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.get(`/tasks/${taskId}/replay`)
      const data = res.data?.data ?? res.data
      setReplayData(data)
      setCurrentIndex(0)
      setIsPlaying(false)
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to load replay data')
    } finally {
      setLoading(false)
    }
  }, [taskId])

  useEffect(() => {
    if (isOpen) fetchReplay()
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
  }, [isOpen, fetchReplay])

  // Play/pause animation
  useEffect(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }

    if (isPlaying && replayData && replayData.positions.length > 0) {
      intervalRef.current = setInterval(() => {
        setCurrentIndex(prev => {
          if (prev >= replayData.positions.length - 1) {
            setIsPlaying(false)
            return prev
          }
          return prev + 1
        })
      }, 200 / speed)
    }

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
  }, [isPlaying, speed, replayData])

  const currentPos = replayData?.positions[currentIndex]
  const progress = replayData && replayData.positions.length > 0
    ? Math.round((currentIndex / (replayData.positions.length - 1)) * 100) || 0
    : 0

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-4xl h-[600px] mx-4 bg-card border border-border rounded-xl shadow-2xl overflow-hidden animate-scale-in flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0">
          <div className="flex items-center gap-3">
            <MapPin className="h-5 w-5 text-primary" />
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                Path Replay {replayData?.task.assignedRobotName ? `- ${replayData.task.assignedRobotName}` : ''}
              </h3>
              <p className="text-xs text-muted-foreground">
                {replayData?.task.pickupLocation} → {replayData?.task.deliveryLocation}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-secondary text-muted-foreground">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 3D Canvas */}
        <div className="flex-1 relative">
          {loading ? (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="flex flex-col items-center gap-3">
                <Loader2 className="h-8 w-8 text-primary animate-spin" />
                <p className="text-sm text-muted-foreground">Loading replay data...</p>
              </div>
            </div>
          ) : error ? (
            <div className="absolute inset-0 flex items-center justify-center">
              <p className="text-sm text-red-400">{error}</p>
            </div>
          ) : replayData && replayData.positions.length === 0 ? (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="text-center">
                <MapPin className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
                <p className="text-sm text-muted-foreground">No position data recorded for this task</p>
                <p className="text-xs text-muted-foreground mt-1">Position recording starts when a task is in progress</p>
              </div>
            </div>
          ) : replayData ? (
            <Canvas
              camera={{ position: [20, 25, 30], fov: 50 }}
              style={{ background: '#0a0a1a' }}
            >
              <ReplayScene
                positions={replayData.positions}
                currentIndex={currentIndex}
                pathColor="#3b82f6"
              />
              <OrbitControls
                enableDamping
                dampingFactor={0.05}
                minDistance={5}
                maxDistance={60}
                maxPolarAngle={Math.PI / 2.1}
              />
            </Canvas>
          ) : null}

          {/* Telemetry overlay */}
          {currentPos && (
            <div className="absolute top-3 left-3 bg-black/60 backdrop-blur-sm rounded-lg p-2.5 border border-border/50 text-xs space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Battery:</span>
                <span className={`font-mono font-bold ${currentPos.battery > 50 ? 'text-green-400' : currentPos.battery > 20 ? 'text-yellow-400' : 'text-red-400'}`}>
                  {Math.round(currentPos.battery)}%
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Speed:</span>
                <span className="font-mono font-bold text-foreground">{currentPos.speed.toFixed(2)} m/s</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Position:</span>
                <span className="font-mono text-foreground">({currentPos.position.x.toFixed(1)}, {currentPos.position.y.toFixed(1)})</span>
              </div>
            </div>
          )}
        </div>

        {/* Controls */}
        {replayData && replayData.positions.length > 0 && (
          <div className="px-4 py-3 border-t border-border shrink-0 space-y-2">
            {/* Timeline scrubber */}
            <input
              type="range"
              min={0}
              max={Math.max(0, replayData.positions.length - 1)}
              value={currentIndex}
              onChange={(e) => { setCurrentIndex(parseInt(e.target.value)); setIsPlaying(false) }}
              className="w-full h-1.5 bg-secondary rounded-full appearance-none cursor-pointer accent-primary"
            />

            {/* Playback controls */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => { setCurrentIndex(0); setIsPlaying(false) }}
                  className="p-1.5 rounded-lg hover:bg-secondary text-muted-foreground transition-colors"
                  title="Restart"
                >
                  <SkipBack className="h-4 w-4" />
                </button>
                <button
                  onClick={() => setIsPlaying(!isPlaying)}
                  className="p-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </button>
              </div>

              {/* Progress */}
              <span className="text-xs text-muted-foreground font-mono tabular-nums">
                {currentIndex + 1} / {replayData.positions.length} ({progress}%)
              </span>

              {/* Speed controls */}
              <div className="flex items-center gap-1">
                <FastForward className="h-3.5 w-3.5 text-muted-foreground" />
                {[1, 2, 4].map(s => (
                  <button
                    key={s}
                    onClick={() => setSpeed(s)}
                    className={`px-2 py-1 rounded text-xs font-medium transition-colors ${
                      speed === s
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-secondary text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {s}x
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
