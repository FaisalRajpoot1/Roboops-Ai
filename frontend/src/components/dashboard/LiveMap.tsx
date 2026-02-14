import { useState, useRef, useMemo, useCallback, Suspense, useEffect } from 'react'
import { cn } from '@/lib/utils'
import { useAppSelector } from '@/store/hooks'
import { ROBOT_STATUS_COLORS } from '@/utils/constants'
import { Maximize2, Minimize2, Box, Layers, RotateCcw, Zap, Eye, Building2, Flame, Route } from 'lucide-react'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { OrbitControls, Grid, Text, RoundedBox, Html, Float, Line } from '@react-three/drei'
import type { Robot } from '@/store/slices/robotsSlice'
import type { Task } from '@/store/slices/tasksSlice'
import * as THREE from 'three'
import { getSocket } from '@/services/websocket'

// ---------------------------------------------------------------------------
// Collision Warning Types
// ---------------------------------------------------------------------------

interface CollisionWarning {
  robot1: { id: string; name: string; position: { x: number; y: number; z: number } }
  robot2: { id: string; name: string; position: { x: number; y: number; z: number } }
  distance: number
  timestamp: string
}

// ---------------------------------------------------------------------------
// Constants & Types
// ---------------------------------------------------------------------------

const STATUS_COLORS: Record<string, string> = {
  active: '#22c55e',
  idle: '#eab308',
  charging: '#3b82f6',
  error: '#ef4444',
  offline: '#6b7280',
}

const ROOM_TYPE_COLORS: Record<string, { fill: string; border: string; label: string; glow: string }> = {
  'Room': { fill: '#111827', border: '#1e3a5f', label: '#64748b', glow: '#1e3a5f' },
  'Pharmacy': { fill: '#1a1840', border: '#4f46e5', label: '#818cf8', glow: '#6366f1' },
  'Laboratory': { fill: '#0f2922', border: '#059669', label: '#6ee7b7', glow: '#10b981' },
  'Nurse Station': { fill: '#1f1535', border: '#7c3aed', label: '#c4b5fd', glow: '#8b5cf6' },
  'Emergency': { fill: '#2a1215', border: '#dc2626', label: '#fca5a5', glow: '#ef4444' },
  'Operating Room': { fill: '#1a2332', border: '#0ea5e9', label: '#7dd3fc', glow: '#38bdf8' },
  'Radiology': { fill: '#1a1a2e', border: '#6366f1', label: '#a5b4fc', glow: '#818cf8' },
  'Cafeteria': { fill: '#1f1a10', border: '#d97706', label: '#fcd34d', glow: '#f59e0b' },
  'Supply Storage': { fill: '#171f14', border: '#65a30d', label: '#bef264', glow: '#84cc16' },
}

function getRoomStyle(name: string) {
  for (const key of Object.keys(ROOM_TYPE_COLORS)) {
    if (name.includes(key) || name.startsWith(key)) return ROOM_TYPE_COLORS[key]
  }
  return ROOM_TYPE_COLORS['Room']
}

// ---------------------------------------------------------------------------
// Location-to-position mapping (mirrors backend hospital.data.ts)
// ---------------------------------------------------------------------------

const LOCATION_POSITIONS: Record<string, { x: number; y: number }> = {
  'Room 101': { x: 5, y: 25 },
  'Room 102': { x: 10, y: 25 },
  'Room 103': { x: 15, y: 25 },
  'Room 104': { x: 20, y: 25 },
  'Room 105': { x: 25, y: 25 },
  'Room 106': { x: 30, y: 25 },
  'Room 107': { x: 35, y: 25 },
  'Room 108': { x: 5, y: 20 },
  'Room 109': { x: 10, y: 20 },
  'Room 110': { x: 15, y: 20 },
  'Pharmacy': { x: 40, y: 25 },
  'Laboratory': { x: 40, y: 5 },
  'Nurse Station': { x: 25, y: 15 },
  'Emergency Ward': { x: 45, y: 15 },
  'Operating Room': { x: 35, y: 5 },
  'Radiology': { x: 20, y: 5 },
  'Cafeteria': { x: 10, y: 5 },
  'Supply Storage': { x: 45, y: 20 },
}

const FLOOR_2_POSITIONS: Record<string, { x: number; y: number }> = {
  'Surgery Suite 1': { x: 10, y: 25 },
  'Surgery Suite 2': { x: 20, y: 25 },
  'Radiology Center': { x: 30, y: 25 },
  'ICU': { x: 40, y: 25 },
  'Recovery Ward': { x: 25, y: 15 },
  'Pre-Op Room': { x: 15, y: 5 },
}

const FLOOR_3_POSITIONS: Record<string, { x: number; y: number }> = {
  'Admin Office': { x: 10, y: 25 },
  'Main Storage': { x: 25, y: 25 },
  'Medical Records': { x: 40, y: 25 },
  'Staff Lounge': { x: 15, y: 5 },
  'Conference Room': { x: 35, y: 5 },
}

const FLOOR_NAMES: Record<number, string> = {
  1: 'Patient Care',
  2: 'Surgery & Imaging',
  3: 'Admin & Storage',
}

const ELEVATOR_POSITIONS = [
  { x: 15, y: 15, label: 'Elevator A' },
  { x: 35, y: 15, label: 'Elevator B' },
]

function getDeliveryPosition(locationName: string): { x: number; y: number } | null {
  // Exact match
  if (LOCATION_POSITIONS[locationName]) return LOCATION_POSITIONS[locationName]
  // Partial match
  const lower = locationName.toLowerCase()
  for (const [key, pos] of Object.entries(LOCATION_POSITIONS)) {
    if (key.toLowerCase().includes(lower) || lower.includes(key.toLowerCase())) {
      return pos
    }
  }
  return null
}

// ---------------------------------------------------------------------------
// 3D Scene Components
// ---------------------------------------------------------------------------

/** Animated pulsing ring for status indication */
function PulsingRing({ color, radius = 0.6, speed = 2 }: { color: string; radius?: number; speed?: number }) {
  const ringRef = useRef<THREE.Mesh>(null)

  useFrame((state) => {
    if (ringRef.current) {
      const t = (Math.sin(state.clock.elapsedTime * speed) + 1) / 2
      ringRef.current.scale.setScalar(1 + t * 0.3)
      const mat = ringRef.current.material as THREE.MeshStandardMaterial
      mat.opacity = 0.15 + (1 - t) * 0.25
    }
  })

  return (
    <mesh ref={ringRef} position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[radius, radius + 0.12, 48]} />
      <meshStandardMaterial
        color={color}
        emissive={color}
        emissiveIntensity={0.6}
        transparent
        opacity={0.3}
        side={THREE.DoubleSide}
      />
    </mesh>
  )
}

/** Battery indicator bar floating above robot */
function BatteryBar({ level, y }: { level: number; y: number }) {
  const barWidth = 0.7
  const fillWidth = barWidth * Math.max(0, Math.min(1, level / 100))
  const fillColor = level > 60 ? '#22c55e' : level > 25 ? '#eab308' : '#ef4444'

  return (
    <group position={[0, y, 0]}>
      {/* Background bar */}
      <mesh position={[0, 0, 0]}>
        <planeGeometry args={[barWidth + 0.06, 0.1]} />
        <meshBasicMaterial color="#1e293b" transparent opacity={0.8} />
      </mesh>
      {/* Fill bar */}
      <mesh position={[(fillWidth - barWidth) / 2, 0, 0.001]}>
        <planeGeometry args={[fillWidth, 0.07]} />
        <meshBasicMaterial color={fillColor} />
      </mesh>
      {/* Percentage text */}
      <Text
        position={[barWidth / 2 + 0.25, 0, 0]}
        fontSize={0.12}
        color="#94a3b8"
        anchorX="left"
        anchorY="middle"
        font={undefined}
      >
        {Math.round(level)}%
      </Text>
    </group>
  )
}

/** Detailed 3D robot model: body + head + antenna + wheels */
function RobotModel({ color, isActive }: { color: string; isActive: boolean }) {
  return (
    <group>
      {/* Base / wheels platform */}
      <mesh position={[0, 0.08, 0]}>
        <cylinderGeometry args={[0.38, 0.42, 0.12, 24]} />
        <meshStandardMaterial color="#1a1a2e" metalness={0.7} roughness={0.3} />
      </mesh>
      {/* Wheel accents */}
      {[0, Math.PI / 2, Math.PI, Math.PI * 1.5].map((angle, i) => (
        <mesh
          key={i}
          position={[Math.cos(angle) * 0.35, 0.08, Math.sin(angle) * 0.35]}
          rotation={[0, angle, 0]}
        >
          <boxGeometry args={[0.08, 0.1, 0.14]} />
          <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.5} />
        </mesh>
      ))}

      {/* Main body - cylinder */}
      <mesh position={[0, 0.35, 0]}>
        <cylinderGeometry args={[0.3, 0.36, 0.42, 24]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={isActive ? 0.25 : 0.1}
          metalness={0.5}
          roughness={0.35}
        />
      </mesh>

      {/* Decorative ring */}
      <mesh position={[0, 0.28, 0]}>
        <torusGeometry args={[0.34, 0.02, 8, 32]} />
        <meshStandardMaterial
          color="#475569"
          metalness={0.8}
          roughness={0.2}
        />
      </mesh>

      {/* Head dome */}
      <mesh position={[0, 0.62, 0]}>
        <sphereGeometry args={[0.22, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial
          color="#0f172a"
          metalness={0.3}
          roughness={0.6}
          transparent
          opacity={0.85}
        />
      </mesh>

      {/* Eye / sensor light */}
      <mesh position={[0.12, 0.55, 0.2]}>
        <sphereGeometry args={[0.04, 12, 8]} />
        <meshStandardMaterial
          color={isActive ? '#22d3ee' : '#475569'}
          emissive={isActive ? '#22d3ee' : '#334155'}
          emissiveIntensity={isActive ? 1.2 : 0.2}
        />
      </mesh>
      <mesh position={[-0.12, 0.55, 0.2]}>
        <sphereGeometry args={[0.04, 12, 8]} />
        <meshStandardMaterial
          color={isActive ? '#22d3ee' : '#475569'}
          emissive={isActive ? '#22d3ee' : '#334155'}
          emissiveIntensity={isActive ? 1.2 : 0.2}
        />
      </mesh>

      {/* Antenna mast */}
      <mesh position={[0, 0.78, 0]}>
        <cylinderGeometry args={[0.015, 0.015, 0.25, 8]} />
        <meshStandardMaterial color="#64748b" metalness={0.6} roughness={0.3} />
      </mesh>
      {/* Antenna tip - glowing */}
      <mesh position={[0, 0.92, 0]}>
        <sphereGeometry args={[0.035, 12, 8]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={isActive ? 1.5 : 0.3}
        />
      </mesh>
    </group>
  )
}

/** Robot representation in 3D space with smooth interpolation */
function RobotMesh({
  robot,
  index,
  onSelect,
  isSelected,
}: {
  robot: Robot
  index: number
  onSelect: (robot: Robot, event: ThreeEvent<MouseEvent>) => void
  isSelected: boolean
}) {
  const groupRef = useRef<THREE.Group>(null)
  const bodyRef = useRef<THREE.Group>(null)
  const posRef = useRef({ x: robot.position.x * 0.8, z: robot.position.y * 0.8 })
  const statusColor = STATUS_COLORS[robot.status] ?? '#6b7280'
  const isActive = robot.status === 'active'

  // Target position
  const targetX = robot.position.x * 0.8
  const targetZ = robot.position.y * 0.8

  useFrame((state, delta) => {
    if (!groupRef.current) return

    // Smooth lerp position interpolation
    const lerpFactor = 1 - Math.pow(0.001, delta)
    posRef.current.x += (targetX - posRef.current.x) * lerpFactor
    posRef.current.z += (targetZ - posRef.current.z) * lerpFactor
    groupRef.current.position.x = posRef.current.x
    groupRef.current.position.z = posRef.current.z

    // Gentle hover animation
    if (bodyRef.current) {
      bodyRef.current.position.y = Math.sin(state.clock.elapsedTime * 1.8 + index * 1.7) * 0.06
      // Slow rotation for active robots
      if (isActive) {
        bodyRef.current.rotation.y += delta * 0.5
      }
    }
  })

  const handleClick = useCallback((e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    onSelect(robot, e)
  }, [robot, onSelect])

  return (
    <group ref={groupRef} position={[posRef.current.x, 0, posRef.current.z]}>
      {/* Clickable area */}
      <mesh
        position={[0, 0.4, 0]}
        onClick={handleClick}
        visible={false}
      >
        <cylinderGeometry args={[0.5, 0.5, 1.2, 16]} />
        <meshBasicMaterial transparent opacity={0} />
      </mesh>

      {/* Selection highlight ring */}
      {isSelected && (
        <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.7, 0.85, 48]} />
          <meshStandardMaterial
            color="#3b82f6"
            emissive="#3b82f6"
            emissiveIntensity={1}
            transparent
            opacity={0.7}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {/* Status pulse ring */}
      <PulsingRing color={statusColor} speed={isActive ? 3 : 1.5} />

      {/* Ground shadow blob */}
      <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.5, 32]} />
        <meshBasicMaterial color="#000000" transparent opacity={0.3} />
      </mesh>

      {/* Robot body group (animated) */}
      <group ref={bodyRef}>
        <RobotModel color={statusColor} isActive={isActive} />
      </group>

      {/* Battery indicator */}
      <BatteryBar level={robot.battery} y={1.15} />

      {/* Robot name label */}
      <Text
        position={[0, 1.35, 0]}
        fontSize={0.22}
        color="#e2e8f0"
        anchorX="center"
        anchorY="middle"
        font={undefined}
        outlineWidth={0.02}
        outlineColor="#000000"
      >
        {robot.name}
      </Text>

      {/* Status badge */}
      <Text
        position={[0, 1.55, 0]}
        fontSize={0.14}
        color={statusColor}
        anchorX="center"
        anchorY="middle"
        font={undefined}
      >
        {robot.status.toUpperCase()}
      </Text>

      {/* Task label if active */}
      {robot.currentTaskName && (
        <Text
          position={[0, -0.15, 0]}
          fontSize={0.12}
          color="#94a3b8"
          anchorX="center"
          anchorY="middle"
          font={undefined}
          maxWidth={2}
        >
          {robot.currentTaskName}
        </Text>
      )}

      {/* Point light on active robots for local illumination */}
      {isActive && (
        <pointLight
          position={[0, 0.6, 0]}
          intensity={0.4}
          distance={3}
          color={statusColor}
        />
      )}
    </group>
  )
}

// ---------------------------------------------------------------------------
// Hospital Floor Plan Components
// ---------------------------------------------------------------------------

/** Wall segment for rooms - semi-transparent with glow */
function RoomWalls({
  width,
  depth,
  height,
  color,
}: {
  width: number
  depth: number
  height: number
  color: string
}) {
  const wallMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color,
        transparent: true,
        opacity: 0.25,
        side: THREE.DoubleSide,
        metalness: 0.1,
        roughness: 0.9,
      }),
    [color]
  )

  const wallEdgeColor = useMemo(() => {
    const c = new THREE.Color(color)
    c.multiplyScalar(1.5)
    return '#' + c.getHexString()
  }, [color])

  return (
    <group>
      {/* Front wall */}
      <mesh position={[0, height / 2, depth / 2]}>
        <planeGeometry args={[width, height]} />
        <primitive object={wallMaterial} attach="material" />
      </mesh>
      {/* Back wall */}
      <mesh position={[0, height / 2, -depth / 2]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[width, height]} />
        <primitive object={wallMaterial.clone()} attach="material" />
      </mesh>
      {/* Left wall */}
      <mesh position={[-width / 2, height / 2, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[depth, height]} />
        <primitive object={wallMaterial.clone()} attach="material" />
      </mesh>
      {/* Right wall */}
      <mesh position={[width / 2, height / 2, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[depth, height]} />
        <primitive object={wallMaterial.clone()} attach="material" />
      </mesh>
      {/* Top edge wireframe */}
      <lineSegments position={[0, height, 0]}>
        <edgesGeometry args={[new THREE.BoxGeometry(width, 0.01, depth)]} />
        <lineBasicMaterial color={wallEdgeColor} transparent opacity={0.6} />
      </lineSegments>
      {/* Bottom edge wireframe */}
      <lineSegments position={[0, 0.01, 0]}>
        <edgesGeometry args={[new THREE.BoxGeometry(width, 0.01, depth)]} />
        <lineBasicMaterial color={wallEdgeColor} transparent opacity={0.4} />
      </lineSegments>
    </group>
  )
}

/** A room block with semi-transparent walls and floor */
function Room({ position, label, width = 3.2, depth = 2.8 }: {
  position: [number, number, number]
  label: string
  width?: number
  depth?: number
}) {
  const style = getRoomStyle(label)
  const [hovered, setHovered] = useState(false)

  return (
    <group
      position={position}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
    >
      {/* Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <planeGeometry args={[width, depth]} />
        <meshStandardMaterial
          color={style.fill}
          emissive={style.glow}
          emissiveIntensity={hovered ? 0.15 : 0.03}
          metalness={0.1}
          roughness={0.9}
        />
      </mesh>

      {/* Walls */}
      <RoomWalls width={width} depth={depth} height={hovered ? 1.0 : 0.8} color={style.border} />

      {/* Room label on floor */}
      <Text
        position={[0, 0.04, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        fontSize={0.28}
        color={style.label}
        anchorX="center"
        anchorY="middle"
        font={undefined}
      >
        {label}
      </Text>
    </group>
  )
}

/** Special rooms with distinct colors and icons */
function SpecialRoom({ position, label, width = 4, depth = 3.5, icon }: {
  position: [number, number, number]
  label: string
  width?: number
  depth?: number
  icon?: string
}) {
  const style = getRoomStyle(label)
  const [hovered, setHovered] = useState(false)

  return (
    <group
      position={position}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
    >
      {/* Floor with colored tint */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <planeGeometry args={[width, depth]} />
        <meshStandardMaterial
          color={style.fill}
          emissive={style.glow}
          emissiveIntensity={hovered ? 0.2 : 0.06}
          metalness={0.1}
          roughness={0.85}
        />
      </mesh>

      {/* Walls */}
      <RoomWalls width={width} depth={depth} height={hovered ? 1.1 : 0.9} color={style.border} />

      {/* Corner accent lights */}
      {[
        [-width / 2 + 0.1, 0.85, -depth / 2 + 0.1],
        [width / 2 - 0.1, 0.85, -depth / 2 + 0.1],
        [-width / 2 + 0.1, 0.85, depth / 2 - 0.1],
        [width / 2 - 0.1, 0.85, depth / 2 - 0.1],
      ].map((pos, i) => (
        <mesh key={i} position={pos as [number, number, number]}>
          <sphereGeometry args={[0.04, 8, 8]} />
          <meshStandardMaterial
            color={style.glow}
            emissive={style.glow}
            emissiveIntensity={1.5}
          />
        </mesh>
      ))}

      {/* Label */}
      <Text
        position={[0, 0.04, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        fontSize={0.3}
        color={style.label}
        anchorX="center"
        anchorY="middle"
        font={undefined}
        outlineWidth={0.01}
        outlineColor="#000000"
      >
        {icon ? `${icon} ${label}` : label}
      </Text>

      {/* Subtle point light for glow effect */}
      <pointLight
        position={[0, 1.2, 0]}
        intensity={hovered ? 0.3 : 0.1}
        distance={4}
        color={style.glow}
      />
    </group>
  )
}

/** Charging station with animated glow */
function ChargingStation({ position, label }: {
  position: [number, number, number]
  label?: string
}) {
  const glowRef = useRef<THREE.Mesh>(null)
  const beamRef = useRef<THREE.Mesh>(null)

  useFrame((state) => {
    if (glowRef.current) {
      const t = (Math.sin(state.clock.elapsedTime * 3) + 1) / 2
      const mat = glowRef.current.material as THREE.MeshStandardMaterial
      mat.emissiveIntensity = 0.5 + t * 0.8
      glowRef.current.scale.setScalar(1 + t * 0.15)
    }
    if (beamRef.current) {
      const t = (Math.sin(state.clock.elapsedTime * 2) + 1) / 2
      const mat = beamRef.current.material as THREE.MeshStandardMaterial
      mat.opacity = 0.05 + t * 0.1
    }
  })

  return (
    <group position={position}>
      {/* Base platform */}
      <RoundedBox args={[1.0, 0.15, 1.0]} radius={0.04} smoothness={4} position={[0, 0.075, 0]}>
        <meshStandardMaterial
          color="#0c1929"
          metalness={0.5}
          roughness={0.4}
        />
      </RoundedBox>

      {/* Charging pad with glow */}
      <mesh ref={glowRef} position={[0, 0.16, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.35, 32]} />
        <meshStandardMaterial
          color="#1e3a5f"
          emissive="#3b82f6"
          emissiveIntensity={0.6}
        />
      </mesh>

      {/* Pulsing outer ring */}
      <PulsingRing color="#3b82f6" radius={0.4} speed={2.5} />

      {/* Vertical beam effect */}
      <mesh ref={beamRef} position={[0, 0.8, 0]}>
        <cylinderGeometry args={[0.15, 0.35, 1.4, 16, 1, true]} />
        <meshStandardMaterial
          color="#3b82f6"
          emissive="#3b82f6"
          emissiveIntensity={0.5}
          transparent
          opacity={0.08}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Lightning bolt icon (using small meshes) */}
      <mesh position={[0, 0.18, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.12, 0.18, 6]} />
        <meshStandardMaterial
          color="#60a5fa"
          emissive="#60a5fa"
          emissiveIntensity={1}
        />
      </mesh>

      {/* Label */}
      <Text
        position={[0, 0.35, 0]}
        fontSize={0.14}
        color="#60a5fa"
        anchorX="center"
        anchorY="middle"
        font={undefined}
        outlineWidth={0.01}
        outlineColor="#000000"
      >
        {label || 'CHARGING'}
      </Text>

      {/* Point light */}
      <pointLight
        position={[0, 0.5, 0]}
        intensity={0.5}
        distance={3}
        color="#3b82f6"
      />
    </group>
  )
}

/** Elevator shaft marker */
function ElevatorShaft({ position, label }: {
  position: [number, number, number]
  label: string
}) {
  const ringRef = useRef<THREE.Mesh>(null)

  useFrame((state) => {
    if (ringRef.current) {
      const t = (Math.sin(state.clock.elapsedTime * 2) + 1) / 2
      ringRef.current.rotation.y = state.clock.elapsedTime * 0.5
      const mat = ringRef.current.material as THREE.MeshStandardMaterial
      mat.opacity = 0.2 + t * 0.3
    }
  })

  return (
    <group position={position}>
      {/* Shaft base */}
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.0, 32]} />
        <meshStandardMaterial
          color="#1a1a2e"
          emissive="#f59e0b"
          emissiveIntensity={0.05}
          metalness={0.3}
          roughness={0.7}
        />
      </mesh>

      {/* Rotating ring */}
      <mesh ref={ringRef} position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.8, 0.95, 6]} />
        <meshStandardMaterial
          color="#f59e0b"
          emissive="#f59e0b"
          emissiveIntensity={0.6}
          transparent
          opacity={0.35}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Vertical beam */}
      <mesh position={[0, 1.0, 0]}>
        <cylinderGeometry args={[0.1, 0.1, 2.0, 8]} />
        <meshStandardMaterial
          color="#f59e0b"
          emissive="#f59e0b"
          emissiveIntensity={0.3}
          transparent
          opacity={0.15}
        />
      </mesh>

      {/* Label */}
      <Text
        position={[0, 0.4, 0]}
        fontSize={0.18}
        color="#f59e0b"
        anchorX="center"
        anchorY="middle"
        font={undefined}
        outlineWidth={0.01}
        outlineColor="#000000"
      >
        {label}
      </Text>

      {/* Point light */}
      <pointLight
        position={[0, 0.5, 0]}
        intensity={0.3}
        distance={3}
        color="#f59e0b"
      />
    </group>
  )
}

/** Corridor floor markings */
function Corridor({
  start,
  end,
  label,
}: {
  start: [number, number]
  end: [number, number]
  label: string
}) {
  const midX = (start[0] + end[0]) / 2
  const midZ = (start[1] + end[1]) / 2
  const dx = end[0] - start[0]
  const dz = end[1] - start[1]
  const length = Math.sqrt(dx * dx + dz * dz)
  const angle = Math.atan2(dz, dx)

  return (
    <group>
      {/* Main corridor line */}
      <mesh
        rotation={[-Math.PI / 2, 0, -angle]}
        position={[midX, 0.015, midZ]}
      >
        <planeGeometry args={[length, 0.06]} />
        <meshStandardMaterial
          color="#334155"
          emissive="#334155"
          emissiveIntensity={0.4}
        />
      </mesh>

      {/* Dashed center line */}
      {Array.from({ length: Math.floor(length / 1.5) }).map((_, i) => {
        const t = (i + 0.5) / Math.floor(length / 1.5)
        const px = start[0] + dx * t
        const pz = start[1] + dz * t
        return (
          <mesh
            key={i}
            rotation={[-Math.PI / 2, 0, -angle]}
            position={[px, 0.018, pz]}
          >
            <planeGeometry args={[0.6, 0.03]} />
            <meshStandardMaterial
              color="#475569"
              emissive="#475569"
              emissiveIntensity={0.3}
            />
          </mesh>
        )
      })}

      {/* Label */}
      <Text
        position={[midX, 0.04, midZ + 0.5]}
        rotation={[-Math.PI / 2, 0, 0]}
        fontSize={0.18}
        color="#334155"
        anchorX="center"
        anchorY="middle"
        font={undefined}
      >
        {label}
      </Text>
    </group>
  )
}

/** Robot info tooltip shown as HTML overlay in 3D space */
function RobotTooltip({ robot, onClose }: { robot: Robot; onClose: () => void }) {
  const color = STATUS_COLORS[robot.status] ?? '#6b7280'

  return (
    <Html
      position={[robot.position.x * 0.8, 2.2, robot.position.y * 0.8]}
      center
      distanceFactor={12}
      style={{ pointerEvents: 'auto' }}
    >
      <div
        className="bg-[#0f1729]/95 border border-[#1e3a5f] rounded-lg p-3 min-w-[200px] backdrop-blur-sm shadow-2xl"
        style={{ borderColor: color + '40' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-2">
          <span className="text-white font-semibold text-sm">{robot.name}</span>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white text-xs px-1"
          >
            X
          </button>
        </div>
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs">
            <span className="text-gray-400">Status</span>
            <span className="font-medium capitalize" style={{ color }}>{robot.status}</span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-gray-400">Battery</span>
            <div className="flex items-center gap-1.5">
              <div className="w-12 h-1.5 bg-gray-700 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${robot.battery}%`,
                    backgroundColor: robot.battery > 60 ? '#22c55e' : robot.battery > 25 ? '#eab308' : '#ef4444',
                  }}
                />
              </div>
              <span className="text-gray-300">{Math.round(robot.battery)}%</span>
            </div>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-gray-400">Speed</span>
            <span className="text-gray-300">{robot.speed.toFixed(1)} m/s</span>
          </div>
          {robot.location && (
            <div className="flex justify-between text-xs">
              <span className="text-gray-400">Location</span>
              <span className="text-gray-300">{robot.location}</span>
            </div>
          )}
          {robot.currentTaskName && (
            <div className="flex justify-between text-xs">
              <span className="text-gray-400">Task</span>
              <span className="text-blue-400 truncate max-w-[120px]">{robot.currentTaskName}</span>
            </div>
          )}
        </div>
      </div>
    </Html>
  )
}

/** Animated dashed path line from robot position to delivery destination */
function PathLine({
  from,
  to,
  color,
}: {
  from: { x: number; y: number }
  to: { x: number; y: number }
  color: string
}) {
  const lineRef = useRef<THREE.Line>(null)
  const dashOffsetRef = useRef(0)

  // Convert positions to 3D (using the same 0.8 scale factor as robots)
  const fromX = from.x * 0.8
  const fromZ = from.y * 0.8
  const toX = to.x * 0.8
  const toZ = to.y * 0.8

  // Create the path with a slight arc through a midpoint
  const points = useMemo(() => {
    const dx = toX - fromX
    const dz = toZ - fromZ
    const dist = Math.sqrt(dx * dx + dz * dz)
    const arcHeight = Math.min(dist * 0.15, 1.5)

    const pts: THREE.Vector3[] = []
    const segments = 32
    for (let i = 0; i <= segments; i++) {
      const t = i / segments
      const x = fromX + (toX - fromX) * t
      const z = fromZ + (toZ - fromZ) * t
      // Arc shape
      const heightT = Math.sin(t * Math.PI)
      const y = 0.15 + heightT * arcHeight
      pts.push(new THREE.Vector3(x, y, z))
    }
    return pts
  }, [fromX, fromZ, toX, toZ])

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry().setFromPoints(points)
    // Compute line distances for dashed effect
    const lineDistances: number[] = [0]
    for (let i = 1; i < points.length; i++) {
      lineDistances.push(
        lineDistances[i - 1] + points[i - 1].distanceTo(points[i])
      )
    }
    geo.setAttribute(
      'lineDistance',
      new THREE.Float32BufferAttribute(lineDistances, 1)
    )
    return geo
  }, [points])

  const material = useMemo(
    () =>
      new THREE.LineDashedMaterial({
        color,
        dashSize: 0.4,
        gapSize: 0.25,
        transparent: true,
        opacity: 0.7,
        linewidth: 1,
      }),
    [color]
  )

  // Animate dash offset for flowing effect
  useFrame((_, delta) => {
    if (lineRef.current) {
      dashOffsetRef.current -= delta * 2
      const mat = lineRef.current.material as THREE.LineDashedMaterial
      ;(mat as any).dashOffset = dashOffsetRef.current
    }
  })

  return (
    <group>
      <primitive
        ref={lineRef}
        object={new THREE.Line(geometry, material)}
      />
      {/* Destination marker - small pulsing diamond */}
      <mesh position={[toX, 0.2, toZ]} rotation={[0, Math.PI / 4, 0]}>
        <boxGeometry args={[0.25, 0.25, 0.25]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.8}
          transparent
          opacity={0.6}
        />
      </mesh>
    </group>
  )
}

/** Camera reset helper + auto-orbit when idle + orthographic toggle */
function CameraController({ resetTrigger, orthoMode }: { resetTrigger: number; orthoMode: boolean }) {
  const { camera, gl } = useThree()
  const prevTrigger = useRef(resetTrigger)
  const idleTimer = useRef(0)
  const isInteracting = useRef(false)
  const orbitAngle = useRef(0)

  useEffect(() => {
    const onStart = () => { isInteracting.current = true; idleTimer.current = 0 }
    const onEnd = () => { isInteracting.current = false; idleTimer.current = 0 }
    gl.domElement.addEventListener('pointerdown', onStart)
    gl.domElement.addEventListener('pointerup', onEnd)
    gl.domElement.addEventListener('wheel', () => { idleTimer.current = 0 })
    return () => {
      gl.domElement.removeEventListener('pointerdown', onStart)
      gl.domElement.removeEventListener('pointerup', onEnd)
    }
  }, [gl])

  useFrame((_, delta) => {
    // Camera reset
    if (resetTrigger !== prevTrigger.current) {
      prevTrigger.current = resetTrigger
      if (orthoMode) {
        camera.position.lerp(new THREE.Vector3(0, 35, 0.01), 0.05)
      } else {
        camera.position.lerp(new THREE.Vector3(15, 20, 22), 0.05)
      }
    }

    // Orthographic-like top-down: just move camera high and look down
    if (orthoMode) {
      const target = new THREE.Vector3(0, 35, 0.01)
      camera.position.lerp(target, 0.04)
      return
    }

    // Auto-orbit when idle for 8 seconds
    if (!isInteracting.current) {
      idleTimer.current += delta
      if (idleTimer.current > 8) {
        orbitAngle.current += delta * 0.08
        const radius = Math.sqrt(camera.position.x ** 2 + camera.position.z ** 2)
        const baseAngle = Math.atan2(camera.position.z, camera.position.x)
        const newAngle = baseAngle + delta * 0.08
        camera.position.x = Math.cos(newAngle) * radius
        camera.position.z = Math.sin(newAngle) * radius
        camera.lookAt(0, 0, 0)
      }
    }
  })

  return null
}

// ---------------------------------------------------------------------------
// Digital Twin Enhancement Components
// ---------------------------------------------------------------------------

/** Hospital bed: simple box + headboard for patient rooms */
function HospitalBed({ position, rotation = 0 }: { position: [number, number, number]; rotation?: number }) {
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      {/* Mattress */}
      <mesh position={[0, 0.22, 0]}>
        <boxGeometry args={[0.5, 0.08, 1.0]} />
        <meshStandardMaterial color="#1e293b" roughness={0.8} metalness={0.1} />
      </mesh>
      {/* Frame/legs */}
      <mesh position={[0, 0.12, 0]}>
        <boxGeometry args={[0.55, 0.04, 1.05]} />
        <meshStandardMaterial color="#475569" metalness={0.6} roughness={0.3} />
      </mesh>
      {/* Headboard */}
      <mesh position={[0, 0.38, -0.48]}>
        <boxGeometry args={[0.5, 0.28, 0.04]} />
        <meshStandardMaterial color="#334155" metalness={0.3} roughness={0.6} />
      </mesh>
      {/* Pillow */}
      <mesh position={[0, 0.28, -0.32]}>
        <boxGeometry args={[0.35, 0.06, 0.2]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.9} metalness={0.0} />
      </mesh>
    </group>
  )
}

/** Pharmacy shelving unit */
function PharmacyShelves({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* Shelf frame */}
      <mesh position={[0, 0.45, 0]}>
        <boxGeometry args={[1.2, 0.9, 0.3]} />
        <meshStandardMaterial color="#1a1840" roughness={0.7} metalness={0.2} transparent opacity={0.8} />
      </mesh>
      {/* Shelf dividers */}
      {[0.15, 0.45, 0.75].map((y, i) => (
        <mesh key={i} position={[0, y, 0]}>
          <boxGeometry args={[1.18, 0.02, 0.28]} />
          <meshStandardMaterial color="#4f46e5" roughness={0.5} metalness={0.4} emissive="#4f46e5" emissiveIntensity={0.1} />
        </mesh>
      ))}
      {/* Bottles/boxes on shelves */}
      {[-0.35, 0, 0.35].map((x, i) =>
        [0.22, 0.52].map((y, j) => (
          <mesh key={`${i}-${j}`} position={[x, y, 0]}>
            <boxGeometry args={[0.15, 0.12, 0.12]} />
            <meshStandardMaterial
              color={['#6366f1', '#818cf8', '#4f46e5'][i]}
              emissive={['#6366f1', '#818cf8', '#4f46e5'][i]}
              emissiveIntensity={0.15}
              roughness={0.6}
              metalness={0.2}
            />
          </mesh>
        ))
      )}
    </group>
  )
}

/** Lab table with equipment */
function LabTable({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* Table top */}
      <mesh position={[0, 0.4, 0]}>
        <boxGeometry args={[1.4, 0.05, 0.7]} />
        <meshStandardMaterial color="#1a2e22" metalness={0.3} roughness={0.5} />
      </mesh>
      {/* Legs */}
      {[[-0.6, 0.2, -0.25], [0.6, 0.2, -0.25], [-0.6, 0.2, 0.25], [0.6, 0.2, 0.25]].map((p, i) => (
        <mesh key={i} position={p as [number, number, number]}>
          <boxGeometry args={[0.05, 0.4, 0.05]} />
          <meshStandardMaterial color="#475569" metalness={0.5} roughness={0.3} />
        </mesh>
      ))}
      {/* Microscope-like object */}
      <mesh position={[-0.3, 0.55, 0]}>
        <cylinderGeometry args={[0.05, 0.08, 0.25, 8]} />
        <meshStandardMaterial color="#059669" emissive="#059669" emissiveIntensity={0.3} metalness={0.6} roughness={0.3} />
      </mesh>
      {/* Beaker */}
      <mesh position={[0.3, 0.52, 0]}>
        <cylinderGeometry args={[0.06, 0.04, 0.2, 8]} />
        <meshStandardMaterial color="#10b981" transparent opacity={0.4} metalness={0.1} roughness={0.2} />
      </mesh>
    </group>
  )
}

/** Nurse station L-shaped desk */
function NurseDesk({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* Long section */}
      <mesh position={[0, 0.4, 0]}>
        <boxGeometry args={[2.0, 0.06, 0.8]} />
        <meshStandardMaterial color="#1f1535" metalness={0.2} roughness={0.6} />
      </mesh>
      {/* Short L section */}
      <mesh position={[-0.8, 0.4, -0.6]}>
        <boxGeometry args={[0.6, 0.06, 0.5]} />
        <meshStandardMaterial color="#1f1535" metalness={0.2} roughness={0.6} />
      </mesh>
      {/* Front panel */}
      <mesh position={[0, 0.22, 0.39]}>
        <boxGeometry args={[2.0, 0.42, 0.03]} />
        <meshStandardMaterial color="#7c3aed" transparent opacity={0.2} metalness={0.3} roughness={0.5} emissive="#7c3aed" emissiveIntensity={0.08} />
      </mesh>
      {/* Monitors on desk */}
      {[-0.5, 0.3].map((x, i) => (
        <group key={i} position={[x, 0.65, -0.1]}>
          <mesh>
            <boxGeometry args={[0.4, 0.28, 0.03]} />
            <meshStandardMaterial color="#0f172a" emissive="#7c3aed" emissiveIntensity={0.15} metalness={0.4} roughness={0.3} />
          </mesh>
          {/* Screen glow */}
          <mesh position={[0, 0, 0.02]}>
            <planeGeometry args={[0.35, 0.22]} />
            <meshStandardMaterial color="#1a1040" emissive="#8b5cf6" emissiveIntensity={0.3} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/** Door between rooms and corridors */
function Door({ position, rotation = 0 }: { position: [number, number, number]; rotation?: number }) {
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      {/* Door frame */}
      <mesh position={[0, 0.4, 0]}>
        <boxGeometry args={[0.6, 0.8, 0.06]} />
        <meshStandardMaterial color="#1e293b" metalness={0.4} roughness={0.5} transparent opacity={0.6} />
      </mesh>
      {/* Door slightly ajar (rotated) */}
      <mesh position={[0.28, 0.4, 0.12]} rotation={[0, 0.4, 0]}>
        <boxGeometry args={[0.55, 0.76, 0.04]} />
        <meshStandardMaterial color="#334155" metalness={0.3} roughness={0.6} transparent opacity={0.5} />
      </mesh>
      {/* Handle */}
      <mesh position={[0.05, 0.38, 0.15]}>
        <sphereGeometry args={[0.025, 8, 8]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.2} />
      </mesh>
    </group>
  )
}

/** Floating room sign above entrance */
function RoomSign({ position, label, color }: { position: [number, number, number]; label: string; color: string }) {
  return (
    <group position={position}>
      {/* Sign backing */}
      <mesh>
        <boxGeometry args={[1.2, 0.25, 0.04]} />
        <meshStandardMaterial color="#0f172a" metalness={0.3} roughness={0.5} transparent opacity={0.85} />
      </mesh>
      {/* Emissive border */}
      <lineSegments>
        <edgesGeometry args={[new THREE.BoxGeometry(1.2, 0.25, 0.04)]} />
        <lineBasicMaterial color={color} transparent opacity={0.5} />
      </lineSegments>
      <Text
        position={[0, 0, 0.03]}
        fontSize={0.1}
        color={color}
        anchorX="center"
        anchorY="middle"
        font={undefined}
      >
        {label}
      </Text>
    </group>
  )
}

/** Emergency exit sign - small red glowing box */
function ExitSign({ position }: { position: [number, number, number] }) {
  const matRef = useRef<THREE.MeshStandardMaterial>(null)
  useFrame((state) => {
    if (matRef.current) {
      matRef.current.emissiveIntensity = 0.6 + Math.sin(state.clock.elapsedTime * 2) * 0.3
    }
  })
  return (
    <group position={position}>
      <mesh>
        <boxGeometry args={[0.5, 0.18, 0.06]} />
        <meshStandardMaterial ref={matRef} color="#7f1d1d" emissive="#ef4444" emissiveIntensity={0.6} roughness={0.5} metalness={0.2} />
      </mesh>
      <Text position={[0, 0, 0.04]} fontSize={0.08} color="#fca5a5" anchorX="center" anchorY="middle" font={undefined}>
        EXIT
      </Text>
    </group>
  )
}

/** Ceiling light - emissive rectangle */
function CeilingLight({ position, color = '#e2e8f0', flicker = false }: {
  position: [number, number, number]; color?: string; flicker?: boolean
}) {
  const matRef = useRef<THREE.MeshStandardMaterial>(null)
  useFrame((state) => {
    if (matRef.current && flicker) {
      // Very subtle flicker
      const noise = Math.sin(state.clock.elapsedTime * 17.3) * 0.02 + Math.sin(state.clock.elapsedTime * 31.7) * 0.01
      matRef.current.emissiveIntensity = 0.5 + noise
    }
  })
  return (
    <group position={position}>
      <mesh>
        <boxGeometry args={[0.8, 0.04, 0.3]} />
        <meshStandardMaterial ref={matRef} color="#1e293b" emissive={color} emissiveIntensity={0.5} roughness={0.3} metalness={0.2} />
      </mesh>
      <pointLight position={[0, -0.1, 0]} intensity={0.15} distance={4} color={color} />
    </group>
  )
}

/** Blinking emergency lights */
function EmergencyLight({ position }: { position: [number, number, number] }) {
  const matRef = useRef<THREE.MeshStandardMaterial>(null)
  const lightRef = useRef<THREE.PointLight>(null)
  useFrame((state) => {
    const pulse = (Math.sin(state.clock.elapsedTime * 4) + 1) / 2
    if (matRef.current) {
      matRef.current.emissiveIntensity = 0.3 + pulse * 1.5
    }
    if (lightRef.current) {
      lightRef.current.intensity = 0.1 + pulse * 0.4
    }
  })
  return (
    <group position={position}>
      <mesh>
        <sphereGeometry args={[0.08, 12, 8]} />
        <meshStandardMaterial ref={matRef} color="#7f1d1d" emissive="#ef4444" emissiveIntensity={1} />
      </mesh>
      <pointLight ref={lightRef} intensity={0.3} distance={3} color="#ef4444" />
    </group>
  )
}

/** Animated floor arrows in corridors */
function CorridorArrows({ start, end }: { start: [number, number]; end: [number, number] }) {
  const groupRef = useRef<THREE.Group>(null)
  const dx = end[0] - start[0]
  const dz = end[1] - start[1]
  const length = Math.sqrt(dx * dx + dz * dz)
  const angle = Math.atan2(dz, dx)
  const arrowCount = Math.floor(length / 3)

  useFrame((state) => {
    if (!groupRef.current) return
    const children = groupRef.current.children
    for (let i = 0; i < children.length; i++) {
      const mat = (children[i] as THREE.Mesh).material as THREE.MeshStandardMaterial
      if (mat) {
        // Flowing animation: each arrow pulses in sequence
        const phase = (state.clock.elapsedTime * 0.8 + i * 0.3) % 1
        mat.opacity = 0.08 + phase * 0.18
      }
    }
  })

  const arrowShape = useMemo(() => {
    const shape = new THREE.Shape()
    shape.moveTo(0, 0.12)
    shape.lineTo(0.2, 0)
    shape.lineTo(0, -0.12)
    shape.lineTo(0.05, 0)
    shape.closePath()
    return new THREE.ShapeGeometry(shape)
  }, [])

  return (
    <group ref={groupRef}>
      {Array.from({ length: arrowCount }).map((_, i) => {
        const t = (i + 0.5) / arrowCount
        const px = start[0] + dx * t
        const pz = start[1] + dz * t
        return (
          <mesh
            key={i}
            position={[px, 0.025, pz]}
            rotation={[-Math.PI / 2, 0, -angle]}
            geometry={arrowShape}
          >
            <meshStandardMaterial
              color="#22d3ee"
              emissive="#22d3ee"
              emissiveIntensity={0.4}
              transparent
              opacity={0.15}
              side={THREE.DoubleSide}
            />
          </mesh>
        )
      })}
    </group>
  )
}

/** Charging station energy particles */
function ChargingParticles({ position }: { position: [number, number, number] }) {
  const particleCount = 8
  const particlesRef = useRef<THREE.Group>(null)

  useFrame((state) => {
    if (!particlesRef.current) return
    particlesRef.current.children.forEach((child, i) => {
      const mesh = child as THREE.Mesh
      const speed = 0.4 + (i % 3) * 0.15
      const yPos = ((state.clock.elapsedTime * speed + i * 0.4) % 1.5)
      mesh.position.y = yPos
      const mat = mesh.material as THREE.MeshStandardMaterial
      mat.opacity = yPos < 0.3 ? yPos / 0.3 * 0.5 : yPos > 1.2 ? (1.5 - yPos) / 0.3 * 0.5 : 0.5
      mesh.position.x = Math.sin(state.clock.elapsedTime * 1.5 + i * 1.2) * 0.25
      mesh.position.z = Math.cos(state.clock.elapsedTime * 1.5 + i * 1.2) * 0.25
    })
  })

  return (
    <group position={position} ref={particlesRef}>
      {Array.from({ length: particleCount }).map((_, i) => (
        <mesh key={i} position={[0, 0, 0]}>
          <sphereGeometry args={[0.03, 6, 6]} />
          <meshStandardMaterial
            color="#60a5fa"
            emissive="#3b82f6"
            emissiveIntensity={1.5}
            transparent
            opacity={0.5}
          />
        </mesh>
      ))}
    </group>
  )
}

/** Holographic grid overlay on the floor */
function HolographicGrid() {
  const matRef = useRef<THREE.ShaderMaterial>(null)

  const shader = useMemo(() => ({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#0ea5e9') },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        vec2 grid = abs(fract(vUv * 50.0 - 0.5) - 0.5) / fwidth(vUv * 50.0);
        float line = min(grid.x, grid.y);
        float gridAlpha = 1.0 - min(line, 1.0);
        gridAlpha *= 0.06;
        // Fade at edges
        float edgeFade = smoothstep(0.0, 0.05, vUv.x) * smoothstep(1.0, 0.95, vUv.x)
                       * smoothstep(0.0, 0.05, vUv.y) * smoothstep(1.0, 0.95, vUv.y);
        gl_FragColor = vec4(uColor, gridAlpha * edgeFade);
      }
    `,
  }), [])

  useFrame((state) => {
    if (matRef.current) {
      matRef.current.uniforms.uTime.value = state.clock.elapsedTime
    }
  })

  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
      <planeGeometry args={[50, 30]} />
      <shaderMaterial
        ref={matRef}
        {...shader}
        transparent
        side={THREE.DoubleSide}
        depthWrite={false}
      />
    </mesh>
  )
}

/** Scan line that sweeps across the floor periodically */
function ScanLine() {
  const meshRef = useRef<THREE.Mesh>(null)
  useFrame((state) => {
    if (!meshRef.current) return
    // Sweep from z=-15 to z=15 over 6 seconds, then pause for 4s
    const cycle = state.clock.elapsedTime % 10
    if (cycle < 6) {
      meshRef.current.visible = true
      const t = cycle / 6
      meshRef.current.position.z = -15 + t * 30
      const mat = meshRef.current.material as THREE.MeshStandardMaterial
      // Fade at edges of sweep
      mat.opacity = t < 0.1 ? t / 0.1 * 0.2 : t > 0.9 ? (1 - t) / 0.1 * 0.2 : 0.2
    } else {
      meshRef.current.visible = false
    }
  })
  return (
    <mesh ref={meshRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
      <planeGeometry args={[50, 0.15]} />
      <meshStandardMaterial
        color="#0ea5e9"
        emissive="#0ea5e9"
        emissiveIntensity={1.5}
        transparent
        opacity={0.2}
        side={THREE.DoubleSide}
        depthWrite={false}
      />
    </mesh>
  )
}

/** Perimeter glow around the entire floor boundary */
function PerimeterGlow() {
  const matRef = useRef<THREE.MeshStandardMaterial>(null)
  useFrame((state) => {
    if (matRef.current) {
      matRef.current.emissiveIntensity = 0.3 + Math.sin(state.clock.elapsedTime * 0.5) * 0.15
    }
  })
  const points = useMemo(() => {
    const hw = 25, hd = 15
    return [
      new THREE.Vector3(-hw, 0.05, -hd),
      new THREE.Vector3(hw, 0.05, -hd),
      new THREE.Vector3(hw, 0.05, hd),
      new THREE.Vector3(-hw, 0.05, hd),
      new THREE.Vector3(-hw, 0.05, -hd),
    ]
  }, [])
  const tubeGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0)
    return new THREE.TubeGeometry(curve, 120, 0.04, 6, false)
  }, [points])

  return (
    <mesh geometry={tubeGeo}>
      <meshStandardMaterial
        ref={matRef}
        color="#0c2d4a"
        emissive="#0ea5e9"
        emissiveIntensity={0.35}
        transparent
        opacity={0.5}
      />
    </mesh>
  )
}

/** Small floating HUD data readout */
function DataReadout({ position, label, value, color = '#0ea5e9' }: {
  position: [number, number, number]; label: string; value: string; color?: string
}) {
  return (
    <group position={position}>
      {/* Backing panel */}
      <mesh>
        <planeGeometry args={[1.1, 0.4]} />
        <meshStandardMaterial color="#0a0f1e" emissive={color} emissiveIntensity={0.02} transparent opacity={0.7} side={THREE.DoubleSide} />
      </mesh>
      {/* Border */}
      <lineSegments>
        <edgesGeometry args={[new THREE.PlaneGeometry(1.1, 0.4)]} />
        <lineBasicMaterial color={color} transparent opacity={0.3} />
      </lineSegments>
      <Text position={[0, 0.08, 0.01]} fontSize={0.07} color="#64748b" anchorX="center" anchorY="middle" font={undefined}>
        {label}
      </Text>
      <Text position={[0, -0.07, 0.01]} fontSize={0.11} color={color} anchorX="center" anchorY="middle" font={undefined}>
        {value}
      </Text>
    </group>
  )
}

/** All hospital furniture and environment details, memoized */
function HospitalFurniture() {
  return (
    <group>
      {/* Beds in patient rooms - Top row (Rooms 101-107) */}
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <group key={`beds-top-${i}`}>
          <HospitalBed position={[-12 + i * 3.8 - 0.7, 0, -10.5 - 0.3]} rotation={Math.PI / 2} />
          <HospitalBed position={[-12 + i * 3.8 + 0.7, 0, -10.5 - 0.3]} rotation={Math.PI / 2} />
        </group>
      ))}
      {/* Beds in bottom row rooms (108-110) */}
      {[0, 1, 2].map((i) => (
        <group key={`beds-bot-${i}`}>
          <HospitalBed position={[-12 + i * 3.8 - 0.7, 0, 10.5 + 0.3]} rotation={-Math.PI / 2} />
          <HospitalBed position={[-12 + i * 3.8 + 0.7, 0, 10.5 + 0.3]} rotation={-Math.PI / 2} />
        </group>
      ))}

      {/* Pharmacy shelves */}
      <PharmacyShelves position={[-20.8, 0, -4.5]} />
      <PharmacyShelves position={[-19.2, 0, -4.5]} />

      {/* Lab tables */}
      <LabTable position={[-20.5, 0, 5]} />
      <LabTable position={[-19, 0, 5.8]} />

      {/* Nurse station desk */}
      <NurseDesk position={[20, 0, 0]} />

      {/* Doors for top row rooms */}
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <Door key={`door-top-${i}`} position={[-12 + i * 3.8, 0, -10.5 + 1.5]} rotation={0} />
      ))}
      {/* Doors for bottom row rooms */}
      {[0, 1, 2].map((i) => (
        <Door key={`door-bot-${i}`} position={[-12 + i * 3.8, 0, 10.5 - 1.5]} rotation={Math.PI} />
      ))}
      {/* Doors for special rooms */}
      <Door position={[-20, 0, -4 + 2]} rotation={0} />
      <Door position={[-20, 0, 5 - 2]} rotation={Math.PI} />
      <Door position={[20, 0, 0 + 2.25]} rotation={0} />
      <Door position={[15, 0, 10.5 - 1.5]} rotation={Math.PI} />
      <Door position={[8, 0, -10.5 + 1.5]} rotation={0} />

      {/* Room signs above entrances (special rooms) */}
      <RoomSign position={[-20, 1.4, -2]} label="PHARMACY" color="#818cf8" />
      <RoomSign position={[-20, 1.4, 3]} label="LABORATORY" color="#6ee7b7" />
      <RoomSign position={[20, 1.4, 2.3]} label="NURSE STATION" color="#c4b5fd" />
      <RoomSign position={[15, 1.4, 9]} label="EMERGENCY" color="#fca5a5" />
      <RoomSign position={[8, 1.4, -9]} label="OPERATING ROOM" color="#7dd3fc" />
      <RoomSign position={[-5, 1.4, 9]} label="RADIOLOGY" color="#a5b4fc" />
      <RoomSign position={[4, 1.4, 9]} label="CAFETERIA" color="#fcd34d" />
      <RoomSign position={[20, 1.4, 9]} label="SUPPLY STORAGE" color="#bef264" />

      {/* Exit signs */}
      <ExitSign position={[-24, 1.5, 0]} />
      <ExitSign position={[24, 1.5, 0]} />
      <ExitSign position={[0, 1.5, -14]} />
      <ExitSign position={[0, 1.5, 14]} />

      {/* Emergency lights in emergency room area */}
      <EmergencyLight position={[13, 1.3, 10.5]} />
      <EmergencyLight position={[17, 1.3, 10.5]} />

      {/* Ceiling lights along corridors */}
      {Array.from({ length: 10 }).map((_, i) => (
        <CeilingLight key={`cl-main-${i}`} position={[-22 + i * 5, 2.5, 0]} flicker={i === 3 || i === 7} />
      ))}
      {Array.from({ length: 8 }).map((_, i) => (
        <CeilingLight key={`cl-a-${i}`} position={[-18 + i * 5, 2.5, -5.5]} color="#d4e4ff" flicker={i === 5} />
      ))}
      {Array.from({ length: 8 }).map((_, i) => (
        <CeilingLight key={`cl-b-${i}`} position={[-18 + i * 5, 2.5, 5.5]} color="#d4e4ff" />
      ))}
    </group>
  )
}

/** Animated digital-twin overlay effects */
function DigitalTwinOverlays({ robots }: { robots: Robot[] }) {
  const activeCount = robots.filter(r => r.status === 'active').length
  const chargingCount = robots.filter(r => r.status === 'charging').length
  const avgBattery = robots.length > 0 ? Math.round(robots.reduce((s, r) => s + r.battery, 0) / robots.length) : 0

  return (
    <group>
      {/* Holographic grid */}
      <HolographicGrid />

      {/* Scan line sweep */}
      <ScanLine />

      {/* Perimeter glow */}
      <PerimeterGlow />

      {/* Floor direction arrows along main corridors */}
      <CorridorArrows start={[-23, 0]} end={[23, 0]} />
      <CorridorArrows start={[23, -5.5]} end={[-23, -5.5]} />
      <CorridorArrows start={[-23, 5.5]} end={[23, 5.5]} />

      {/* Charging station particles */}
      <ChargingParticles position={[-8, 0.2, 0]} />
      <ChargingParticles position={[0, 0.2, 3.5]} />
      <ChargingParticles position={[8, 0.2, 0]} />

      {/* Floating data readouts */}
      <Float speed={0.8} rotationIntensity={0} floatIntensity={0.15} floatingRange={[0, 0.05]}>
        <DataReadout position={[-22, 2.2, -13]} label="FLEET STATUS" value={`${activeCount} ACTIVE / ${robots.length} TOTAL`} color="#22c55e" />
      </Float>
      <Float speed={0.8} rotationIntensity={0} floatIntensity={0.15} floatingRange={[0, 0.05]}>
        <DataReadout position={[22, 2.2, -13]} label="AVG BATTERY" value={`${avgBattery}%`} color="#3b82f6" />
      </Float>
      <Float speed={0.8} rotationIntensity={0} floatIntensity={0.15} floatingRange={[0, 0.05]}>
        <DataReadout position={[-22, 2.2, 13]} label="CHARGING" value={`${chargingCount} ROBOTS`} color="#eab308" />
      </Float>
    </group>
  )
}

// ---------------------------------------------------------------------------
// Collision Warning 3D Component
// ---------------------------------------------------------------------------

function CollisionWarningLine({ warning }: { warning: CollisionWarning }) {
  const sphereRef = useRef<THREE.Mesh>(null)

  const p1 = [warning.robot1.position.x * 0.8, 1.2, warning.robot1.position.y * 0.8] as [number, number, number]
  const p2 = [warning.robot2.position.x * 0.8, 1.2, warning.robot2.position.y * 0.8] as [number, number, number]
  const mid = [(p1[0] + p2[0]) / 2, 1.5, (p1[2] + p2[2]) / 2] as [number, number, number]

  useFrame((state) => {
    if (sphereRef.current) {
      const t = (Math.sin(state.clock.elapsedTime * 6) + 1) / 2
      sphereRef.current.scale.setScalar(0.5 + t * 0.5)
      const mat = sphereRef.current.material as THREE.MeshStandardMaterial
      mat.opacity = 0.3 + t * 0.5
    }
  })

  const points = [new THREE.Vector3(...p1), new THREE.Vector3(...p2)]
  const geometry = new THREE.BufferGeometry().setFromPoints(points)

  return (
    <group>
      <primitive object={new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.8 }))} />
      <mesh ref={sphereRef} position={mid}>
        <sphereGeometry args={[0.3, 16, 16]} />
        <meshStandardMaterial
          color="#ef4444"
          emissive="#ef4444"
          emissiveIntensity={2}
          transparent
          opacity={0.6}
        />
      </mesh>
      <Text
        position={[mid[0], mid[1] + 0.5, mid[2]]}
        fontSize={0.25}
        color="#ef4444"
        anchorX="center"
        anchorY="bottom"
        font={undefined}
      >
        COLLISION WARNING
      </Text>
    </group>
  )
}

// ---------------------------------------------------------------------------
// Heatmap Overlay Component
// ---------------------------------------------------------------------------

/** Returns the location-to-position map for a given floor */
function getFloorPositions(floor: number): Record<string, { x: number; y: number }> {
  if (floor === 2) return FLOOR_2_POSITIONS
  if (floor === 3) return FLOOR_3_POSITIONS
  return LOCATION_POSITIONS
}

/** Task density heatmap rendered as a Canvas2D texture on a plane */
function HeatmapOverlay({ tasks, selectedFloor }: { tasks: Task[]; selectedFloor: number }) {
  const meshRef = useRef<THREE.Mesh>(null)

  // Count tasks by destination location
  const taskCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const task of tasks) {
      if (task.deliveryLocation) {
        counts[task.deliveryLocation] = (counts[task.deliveryLocation] || 0) + 1
      }
      if (task.pickupLocation) {
        counts[task.pickupLocation] = (counts[task.pickupLocation] || 0) + 1
      }
    }
    return counts
  }, [tasks])

  const texture = useMemo(() => {
    const canvasSize = 512
    const canvas = document.createElement('canvas')
    canvas.width = canvasSize
    canvas.height = canvasSize
    const ctx = canvas.getContext('2d')!
    ctx.clearRect(0, 0, canvasSize, canvasSize)

    const floorPositions = getFloorPositions(selectedFloor)
    const maxCount = Math.max(1, ...Object.values(taskCounts))

    for (const [location, pos] of Object.entries(floorPositions)) {
      const count = taskCounts[location] || 0
      if (count === 0) continue

      const intensity = count / maxCount

      // Map world position to canvas coords
      // World coords are pos.x (0-50) and pos.y (0-30)
      // The 3D plane spans -25..25 on x and -15..15 on z (after 0.8 scale = -20..20 x, -12..12 z)
      // But the plane is 50x30 in world, so we map directly
      const cx = (pos.x / 50) * canvasSize
      const cy = (pos.y / 30) * canvasSize

      // Draw circular gradient
      const radius = canvasSize * 0.12
      const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius)

      // Color scale: blue (cold) -> green -> yellow -> red (hot)
      let r: number, g: number, b: number
      if (intensity < 0.25) {
        const t = intensity / 0.25
        r = 0
        g = Math.round(t * 128)
        b = Math.round(255 - t * 127)
      } else if (intensity < 0.5) {
        const t = (intensity - 0.25) / 0.25
        r = 0
        g = Math.round(128 + t * 127)
        b = Math.round(128 - t * 128)
      } else if (intensity < 0.75) {
        const t = (intensity - 0.5) / 0.25
        r = Math.round(t * 255)
        g = 255
        b = 0
      } else {
        const t = (intensity - 0.75) / 0.25
        r = 255
        g = Math.round(255 - t * 255)
        b = 0
      }

      gradient.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${0.7 * intensity + 0.15})`)
      gradient.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, ${0.3 * intensity + 0.05})`)
      gradient.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)

      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, canvasSize, canvasSize)
    }

    const tex = new THREE.CanvasTexture(canvas)
    tex.needsUpdate = true
    return tex
  }, [taskCounts, selectedFloor])

  return (
    <mesh ref={meshRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
      <planeGeometry args={[50 * 0.8, 30 * 0.8]} />
      <meshBasicMaterial
        map={texture}
        transparent
        opacity={0.35}
        depthWrite={false}
        side={THREE.DoubleSide}
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  )
}

// ---------------------------------------------------------------------------
// Robot Trail Visualization Components
// ---------------------------------------------------------------------------

interface TrailPoint {
  x: number
  z: number
  time: number
}

const MAX_TRAIL_POINTS = 30

/** Tracks robot positions over time and renders fading trail lines */
function RobotTrails({ robots, selectedFloor }: { robots: Robot[]; selectedFloor: number }) {
  const trailsRef = useRef<Map<string, TrailPoint[]>>(new Map())
  const [, forceUpdate] = useState(0)

  // Filter robots by floor
  const floorRobots = useMemo(
    () => robots.filter(r => (r.floor || 1) === selectedFloor),
    [robots, selectedFloor]
  )

  // Record positions each frame and trigger re-render periodically
  const lastRecordTime = useRef(0)
  useFrame((state) => {
    const now = state.clock.elapsedTime
    // Record a point every 0.5s
    if (now - lastRecordTime.current < 0.5) return
    lastRecordTime.current = now

    let changed = false
    for (const robot of floorRobots) {
      const posX = robot.position.x * 0.8
      const posZ = robot.position.y * 0.8

      let trail = trailsRef.current.get(robot.id)
      if (!trail) {
        trail = []
        trailsRef.current.set(robot.id, trail)
      }

      // Only add if position actually changed
      const last = trail[trail.length - 1]
      if (!last || Math.abs(last.x - posX) > 0.01 || Math.abs(last.z - posZ) > 0.01) {
        trail.push({ x: posX, z: posZ, time: now })
        // Ring buffer: keep last MAX_TRAIL_POINTS
        if (trail.length > MAX_TRAIL_POINTS) {
          trail.shift()
        }
        changed = true
      }
    }

    if (changed) {
      forceUpdate(v => v + 1)
    }
  })

  return (
    <group>
      {floorRobots.map((robot) => {
        const trail = trailsRef.current.get(robot.id)
        if (!trail || trail.length < 2) return null
        const statusColor = STATUS_COLORS[robot.status] ?? '#6b7280'
        return (
          <RobotTrail
            key={`trail-${robot.id}`}
            points={trail}
            color={statusColor}
          />
        )
      })}
    </group>
  )
}

/** Renders a single robot's trail as fading line segments */
function RobotTrail({ points, color }: { points: TrailPoint[]; color: string }) {
  if (points.length < 2) return null

  const linePoints = useMemo(
    () => points.map(p => new THREE.Vector3(p.x, 0.05, p.z)),
    [points]
  )

  // Fade from transparent (oldest) to opaque (newest)
  const lineColors = useMemo(() => {
    const baseColor = new THREE.Color(color)
    return points.map((_, i) => {
      const t = i / (points.length - 1) // 0 = oldest, 1 = newest
      const faded = baseColor.clone().multiplyScalar(0.3 + t * 0.7)
      return faded
    })
  }, [points, color])

  const vertexColors = useMemo(() => {
    const arr: [number, number, number][] = []
    for (const c of lineColors) {
      arr.push([c.r, c.g, c.b])
    }
    return arr
  }, [lineColors])

  // Use opacity via linewidth trick: render multiple thin segments with varying opacity
  // drei's Line supports vertexColors
  return (
    <Line
      points={linePoints}
      vertexColors={vertexColors}
      lineWidth={2}
      transparent
      opacity={0.8}
    />
  )
}

// ---------------------------------------------------------------------------
// The Full 3D Hospital Scene
// ---------------------------------------------------------------------------

function HospitalScene({
  robots,
  tasks,
  cameraResetTrigger,
  orthoMode,
  collisionWarnings,
  selectedFloor,
  showHeatmap,
  showTrails,
}: {
  robots: Robot[]
  tasks: Task[]
  cameraResetTrigger: number
  orthoMode: boolean
  collisionWarnings: CollisionWarning[]
  selectedFloor: number
  showHeatmap: boolean
  showTrails: boolean
}) {
  // Filter robots by floor
  const floorRobots = robots.filter(r => (r.floor || 1) === selectedFloor)
  const [selectedRobot, setSelectedRobot] = useState<Robot | null>(null)

  const handleRobotSelect = useCallback((robot: Robot, _event: ThreeEvent<MouseEvent>) => {
    setSelectedRobot((prev) => (prev?.id === robot.id ? null : robot))
  }, [])

  const handleBackgroundClick = useCallback(() => {
    setSelectedRobot(null)
  }, [])

  return (
    <>
      {/* Lighting - cinematic digital twin style */}
      <ambientLight intensity={0.2} />
      <hemisphereLight args={['#1a2744', '#080812', 0.35]} />
      <directionalLight
        position={[12, 20, 8]}
        intensity={0.8}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-far={60}
        shadow-camera-left={-30}
        shadow-camera-right={30}
        shadow-camera-top={20}
        shadow-camera-bottom={-20}
      />
      <directionalLight position={[-8, 12, -8]} intensity={0.2} color="#6366f1" />
      <pointLight position={[0, 10, 0]} intensity={0.35} color="#0ea5e9" distance={40} />
      {/* Warm accent light */}
      <pointLight position={[-18, 5, 0]} intensity={0.15} color="#f59e0b" distance={15} />
      <pointLight position={[18, 5, 0]} intensity={0.15} color="#8b5cf6" distance={15} />
      {/* Subtle cyan rim lights for digital twin feel */}
      <pointLight position={[-25, 3, -15]} intensity={0.1} color="#0ea5e9" distance={20} />
      <pointLight position={[25, 3, 15]} intensity={0.1} color="#0ea5e9" distance={20} />

      {/* Background */}
      <color attach="background" args={['#050510']} />
      <fog attach="fog" args={['#050510', 28, 52]} />

      {/* Floor grid */}
      <Grid
        position={[0, 0.005, 0]}
        args={[50, 30]}
        cellSize={1}
        cellThickness={0.4}
        cellColor="#0f172a"
        sectionSize={5}
        sectionThickness={0.8}
        sectionColor="#1e293b"
        fadeDistance={45}
        fadeStrength={1.2}
        infiniteGrid={false}
      />

      {/* Floor plane - clickable to deselect, with subtle reflections */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.01, 0]}
        receiveShadow
        onClick={handleBackgroundClick}
      >
        <planeGeometry args={[52, 32]} />
        <meshStandardMaterial
          color="#080812"
          metalness={0.1}
          roughness={0.7}
        />
      </mesh>

      {/* Floor border accent */}
      <lineSegments position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <edgesGeometry args={[new THREE.PlaneGeometry(50, 30)]} />
        <lineBasicMaterial color="#1e3a5f" transparent opacity={0.4} />
      </lineSegments>

      {/* ==================== ELEVATORS (all floors) ==================== */}

      {ELEVATOR_POSITIONS.map((elev, i) => (
        <ElevatorShaft
          key={`elevator-${i}`}
          position={[(elev.x - 25) * 0.8, 0, (elev.y - 15) * 0.8]}
          label={elev.label}
        />
      ))}

      {/* ==================== FLOOR 1 ROOMS ==================== */}

      {selectedFloor === 1 && (
        <>
          {/* Patient rooms - Top row (Rooms 101-107) */}
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <Room
              key={`room-top-${i}`}
              position={[-12 + i * 3.8, 0, -10.5]}
              label={`Room ${101 + i}`}
              width={3.2}
              depth={3.0}
            />
          ))}

          {/* Patient rooms - Bottom row (Rooms 108-110) */}
          {[0, 1, 2].map((i) => (
            <Room
              key={`room-bot-${i}`}
              position={[-12 + i * 3.8, 0, 10.5]}
              label={`Room ${108 + i}`}
              width={3.2}
              depth={3.0}
            />
          ))}

          {/* Special rooms */}
          <SpecialRoom position={[-20, 0, -4]} label="Pharmacy" width={4.5} depth={4} />
          <SpecialRoom position={[-20, 0, 5]} label="Laboratory" width={4.5} depth={4} />
          <SpecialRoom position={[20, 0, 0]} label="Nurse Station" width={4} depth={4.5} />
          <SpecialRoom position={[15, 0, 10.5]} label="Emergency" width={5} depth={3} />
          <SpecialRoom position={[8, 0, -10.5]} label="Operating Room" width={4.5} depth={3} />
          <SpecialRoom position={[-5, 0, 10.5]} label="Radiology" width={4} depth={3} />
          <SpecialRoom position={[4, 0, 10.5]} label="Cafeteria" width={4} depth={3} />
          <SpecialRoom position={[20, 0, 10.5]} label="Supply Storage" width={4} depth={3} />

          {/* Corridors */}
          <Corridor start={[-23, 0]} end={[23, 0]} label="Main Corridor" />
          <Corridor start={[-23, -5.5]} end={[23, -5.5]} label="Corridor A" />
          <Corridor start={[-23, 5.5]} end={[23, 5.5]} label="Corridor B" />
          <Corridor start={[-12, -12]} end={[-12, 12]} label="" />
          <Corridor start={[0, -12]} end={[0, 12]} label="" />
          <Corridor start={[12, -12]} end={[12, 12]} label="" />

          {/* Charging stations */}
          <ChargingStation position={[-8, 0, 0]} label="CHG-1" />
          <ChargingStation position={[0, 0, 3.5]} label="CHG-2" />
          <ChargingStation position={[8, 0, 0]} label="CHG-3" />
        </>
      )}

      {/* ==================== FLOOR 2 ROOMS ==================== */}

      {selectedFloor === 2 && (
        <>
          {Object.entries(FLOOR_2_POSITIONS).map(([name, pos]) => (
            <SpecialRoom
              key={`f2-${name}`}
              position={[(pos.x - 25) * 0.8, 0, (pos.y - 15) * 0.8]}
              label={name}
              width={4.5}
              depth={3.5}
            />
          ))}
          <Corridor start={[-23, 0]} end={[23, 0]} label="Corridor 2A" />
          <ChargingStation position={[-16, 0, 9.6]} label="CHG-2-1" />
        </>
      )}

      {/* ==================== FLOOR 3 ROOMS ==================== */}

      {selectedFloor === 3 && (
        <>
          {Object.entries(FLOOR_3_POSITIONS).map(([name, pos]) => (
            <SpecialRoom
              key={`f3-${name}`}
              position={[(pos.x - 25) * 0.8, 0, (pos.y - 15) * 0.8]}
              label={name}
              width={4.5}
              depth={3.5}
            />
          ))}
          <Corridor start={[-23, 0]} end={[23, 0]} label="Corridor 3A" />
          <ChargingStation position={[0, 0, 9.6]} label="CHG-3-1" />
        </>
      )}

      {/* ==================== DELIVERY PATHS ==================== */}

      {floorRobots.map((robot) => {
        if (robot.status !== 'active' || !robot.currentTask) return null
        // Find the task for this robot
        const task = tasks.find(
          (t) =>
            t.assignedRobot === robot.id &&
            (t.status === 'in_progress' || t.status === 'active' || t.status === 'assigned') &&
            t.deliveryLocation
        )
        if (!task || !task.deliveryLocation) return null
        const dest = getDeliveryPosition(task.deliveryLocation)
        if (!dest) return null

        const pathColor = STATUS_COLORS[robot.status] ?? '#22c55e'
        return (
          <PathLine
            key={`path-${robot.id}`}
            from={{ x: robot.position.x, y: robot.position.y }}
            to={dest}
            color={pathColor}
          />
        )
      })}

      {/* ==================== ROBOTS ==================== */}

      {floorRobots.map((robot, i) => (
        <RobotMesh
          key={robot.id}
          robot={robot}
          index={i}
          onSelect={handleRobotSelect}
          isSelected={selectedRobot?.id === robot.id}
        />
      ))}

      {/* Robot tooltip */}
      {selectedRobot && (
        <RobotTooltip
          robot={selectedRobot}
          onClose={() => setSelectedRobot(null)}
        />
      )}

      {/* ==================== HOSPITAL FURNITURE (Floor 1 only) ==================== */}
      {selectedFloor === 1 && <HospitalFurniture />}

      {/* ==================== COLLISION WARNINGS ==================== */}
      {collisionWarnings.map((warning, i) => (
        <CollisionWarningLine key={`collision-${i}`} warning={warning} />
      ))}

      {/* ==================== HEATMAP OVERLAY ==================== */}
      {showHeatmap && <HeatmapOverlay tasks={tasks} selectedFloor={selectedFloor} />}

      {/* ==================== ROBOT TRAILS ==================== */}
      {showTrails && <RobotTrails robots={robots} selectedFloor={selectedFloor} />}

      {/* ==================== DIGITAL TWIN OVERLAYS ==================== */}
      <DigitalTwinOverlays robots={floorRobots} />

      {/* ==================== DECORATIVE ELEMENTS ==================== */}

      {/* Building title floating text */}
      <Float speed={1} rotationIntensity={0} floatIntensity={0.3} floatingRange={[0, 0.1]}>
        <Text
          position={[0, 3.8, -15.5]}
          fontSize={0.9}
          color="#1e3a5f"
          anchorX="center"
          anchorY="middle"
          font={undefined}
          outlineWidth={0.03}
          outlineColor="#0a1628"
        >
          ROBOOPS HOSPITAL - DIGITAL TWIN
        </Text>
        <Text
          position={[0, 3.2, -15.5]}
          fontSize={0.35}
          color="#0ea5e9"
          anchorX="center"
          anchorY="middle"
          font={undefined}
        >
          {`FLOOR ${selectedFloor} - ${FLOOR_NAMES[selectedFloor] || 'UNKNOWN'} - LIVE MONITORING`}
        </Text>
      </Float>

      {/* Camera controls */}
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minDistance={orthoMode ? 15 : 6}
        maxDistance={orthoMode ? 50 : 45}
        maxPolarAngle={orthoMode ? 0.1 : Math.PI / 2.1}
        target={[0, 0, 0]}
        rotateSpeed={orthoMode ? 0 : 0.5}
        zoomSpeed={0.8}
        enableRotate={!orthoMode}
      />

      <CameraController resetTrigger={cameraResetTrigger} orthoMode={orthoMode} />
    </>
  )
}

// ---------------------------------------------------------------------------
// 2D SVG Fallback Map (Polished)
// ---------------------------------------------------------------------------

function Map2D({ robots, tasks }: { robots: Robot[]; tasks: Task[] }) {
  const svgW = 700
  const svgH = 420
  const [hoveredRobot, setHoveredRobot] = useState<string | null>(null)
  const [selectedRobot, setSelectedRobot] = useState<Robot | null>(null)

  // Scale robot positions to SVG space. Robot coords are roughly 0..50 x, 0..30 y
  const scaleX = (x: number) => 40 + x * ((svgW - 80) / 50)
  const scaleY = (y: number) => svgH - 40 - y * ((svgH - 80) / 30)

  const roomData = useMemo(() => {
    const topRooms = [0, 1, 2, 3, 4, 5, 6].map((i) => ({
      x: 55 + i * 82,
      y: 20,
      w: 72,
      h: 52,
      label: `Room ${101 + i}`,
      type: 'Room' as const,
    }))
    const bottomRooms = [0, 1, 2].map((i) => ({
      x: 55 + i * 82,
      y: 348,
      w: 72,
      h: 52,
      label: `Room ${108 + i}`,
      type: 'Room' as const,
    }))
    return [...topRooms, ...bottomRooms]
  }, [])

  const specialRooms = useMemo(() => [
    { x: 10, y: 90, w: 55, h: 70, label: 'Pharmacy', type: 'Pharmacy' },
    { x: 10, y: 175, w: 55, h: 70, label: 'Laboratory', type: 'Laboratory' },
    { x: 635, y: 130, w: 55, h: 80, label: 'Nurse Stn', type: 'Nurse Station' },
    { x: 480, y: 348, w: 68, h: 52, label: 'Emergency', type: 'Emergency' },
    { x: 300, y: 20, w: 68, h: 52, label: 'OR', type: 'Operating Room' },
    { x: 560, y: 348, w: 68, h: 52, label: 'Radiology', type: 'Radiology' },
    { x: 390, y: 348, w: 68, h: 52, label: 'Cafeteria', type: 'Cafeteria' },
    { x: 300, y: 348, w: 68, h: 52, label: 'Storage', type: 'Supply Storage' },
  ], [])

  const chargingStations = useMemo(() => [
    { cx: 220, cy: 210, label: 'CHG-1' },
    { cx: 350, cy: 230, label: 'CHG-2' },
    { cx: 480, cy: 210, label: 'CHG-3' },
  ], [])

  return (
    <div className="relative w-full h-full">
      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="w-full h-full"
        style={{ minHeight: 280 }}
      >
        <defs>
          {/* Glow filter */}
          <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" result="coloredBlur" />
            <feMerge>
              <feMergeNode in="coloredBlur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="glow-strong" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="5" result="coloredBlur" />
            <feMerge>
              <feMergeNode in="coloredBlur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          {/* Charging station gradient */}
          <radialGradient id="charge-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Background */}
        <rect width={svgW} height={svgH} fill="#060610" rx={8} />

        {/* Grid - subtle */}
        {Array.from({ length: Math.ceil(svgW / 20) + 1 }).map((_, i) => (
          <line
            key={`gx-${i}`}
            x1={i * 20}
            y1={0}
            x2={i * 20}
            y2={svgH}
            stroke="#0f172a"
            strokeWidth={0.5}
          />
        ))}
        {Array.from({ length: Math.ceil(svgH / 20) + 1 }).map((_, i) => (
          <line
            key={`gy-${i}`}
            x1={0}
            y1={i * 20}
            x2={svgW}
            y2={i * 20}
            stroke="#0f172a"
            strokeWidth={0.5}
          />
        ))}

        {/* Building outline */}
        <rect
          x={5}
          y={5}
          width={svgW - 10}
          height={svgH - 10}
          rx={6}
          fill="none"
          stroke="#1e293b"
          strokeWidth={1}
          strokeDasharray="8 4"
        />

        {/* Corridors */}
        <line x1={65} y1={85} x2={630} y2={85} stroke="#1e293b" strokeWidth={1.5} strokeDasharray="10 5" />
        <line x1={65} y1={335} x2={630} y2={335} stroke="#1e293b" strokeWidth={1.5} strokeDasharray="10 5" />
        <line x1={65} y1={210} x2={630} y2={210} stroke="#1e3a5f" strokeWidth={1} strokeDasharray="4 6" />
        {/* Vertical connectors */}
        <line x1={150} y1={85} x2={150} y2={335} stroke="#0f172a" strokeWidth={0.8} strokeDasharray="4 6" />
        <line x1={350} y1={85} x2={350} y2={335} stroke="#0f172a" strokeWidth={0.8} strokeDasharray="4 6" />
        <line x1={550} y1={85} x2={550} y2={335} stroke="#0f172a" strokeWidth={0.8} strokeDasharray="4 6" />

        {/* Corridor labels */}
        <text x={svgW / 2} y={205} textAnchor="middle" fill="#1e3a5f" fontSize={7} fontFamily="monospace" letterSpacing={2}>
          MAIN CORRIDOR
        </text>
        <text x={svgW / 2} y={80} textAnchor="middle" fill="#1e293b" fontSize={6} fontFamily="monospace" letterSpacing={1}>
          CORRIDOR A
        </text>
        <text x={svgW / 2} y={330} textAnchor="middle" fill="#1e293b" fontSize={6} fontFamily="monospace" letterSpacing={1}>
          CORRIDOR B
        </text>

        {/* Patient rooms */}
        {roomData.map((room) => {
          const style = getRoomStyle(room.label)
          return (
            <g key={room.label}>
              <rect
                x={room.x}
                y={room.y}
                width={room.w}
                height={room.h}
                rx={3}
                fill={style.fill}
                stroke={style.border}
                strokeWidth={0.8}
              />
              {/* Room icon */}
              <rect
                x={room.x + 4}
                y={room.y + 4}
                width={8}
                height={8}
                rx={1}
                fill={style.border}
                opacity={0.5}
              />
              <text
                x={room.x + room.w / 2}
                y={room.y + room.h / 2 + 3}
                textAnchor="middle"
                fill={style.label}
                fontSize={8}
                fontFamily="monospace"
                fontWeight="500"
              >
                {room.label}
              </text>
            </g>
          )
        })}

        {/* Special rooms */}
        {specialRooms.map((room) => {
          const style = getRoomStyle(room.type)
          return (
            <g key={room.label}>
              <rect
                x={room.x}
                y={room.y}
                width={room.w}
                height={room.h}
                rx={4}
                fill={style.fill}
                stroke={style.border}
                strokeWidth={1}
              />
              {/* Corner dots for special rooms */}
              {[
                [room.x + 3, room.y + 3],
                [room.x + room.w - 3, room.y + 3],
                [room.x + 3, room.y + room.h - 3],
                [room.x + room.w - 3, room.y + room.h - 3],
              ].map(([cx, cy], i) => (
                <circle key={i} cx={cx} cy={cy} r={1.5} fill={style.glow} opacity={0.6} />
              ))}
              <text
                x={room.x + room.w / 2}
                y={room.y + room.h / 2 + 3}
                textAnchor="middle"
                fill={style.label}
                fontSize={8}
                fontFamily="monospace"
                fontWeight="600"
              >
                {room.label}
              </text>
            </g>
          )
        })}

        {/* Charging stations with glow */}
        {chargingStations.map((cs) => (
          <g key={cs.label}>
            {/* Glow circle */}
            <circle cx={cs.cx} cy={cs.cy} r={20} fill="url(#charge-glow)">
              <animate attributeName="r" from="18" to="24" dur="2s" repeatCount="indefinite" />
            </circle>
            {/* Platform */}
            <rect
              x={cs.cx - 12}
              y={cs.cy - 12}
              width={24}
              height={24}
              rx={4}
              fill="#0c1929"
              stroke="#3b82f6"
              strokeWidth={1}
            />
            {/* Inner indicator */}
            <circle cx={cs.cx} cy={cs.cy - 2} r={5} fill="#1e3a5f" stroke="#3b82f6" strokeWidth={0.5}>
              <animate attributeName="fill" values="#1e3a5f;#2563eb;#1e3a5f" dur="2s" repeatCount="indefinite" />
            </circle>
            {/* Lightning symbol */}
            <text x={cs.cx} y={cs.cy + 1} textAnchor="middle" fill="#60a5fa" fontSize={7} fontFamily="monospace" filter="url(#glow)">
              &#9889;
            </text>
            <text x={cs.cx} y={cs.cy + 18} textAnchor="middle" fill="#3b82f6" fontSize={5.5} fontFamily="monospace">
              {cs.label}
            </text>
          </g>
        ))}

        {/* Delivery path lines */}
        {robots.map((robot) => {
          if (robot.status !== 'active' || !robot.currentTask) return null
          const task = tasks.find(
            (t) =>
              t.assignedRobot === robot.id &&
              (t.status === 'in_progress' || t.status === 'active' || t.status === 'assigned') &&
              t.deliveryLocation
          )
          if (!task || !task.deliveryLocation) return null
          const dest = getDeliveryPosition(task.deliveryLocation)
          if (!dest) return null

          const robotCx = scaleX(robot.position.x)
          const robotCy = scaleY(robot.position.y)
          const destCx = scaleX(dest.x)
          const destCy = scaleY(dest.y)
          const pathColor = STATUS_COLORS[robot.status] ?? '#22c55e'

          return (
            <g key={`path-2d-${robot.id}`}>
              {/* Animated dashed path line */}
              <line
                x1={robotCx}
                y1={robotCy}
                x2={destCx}
                y2={destCy}
                stroke={pathColor}
                strokeWidth={1.2}
                strokeDasharray="6 4"
                opacity={0.5}
              >
                <animate
                  attributeName="stroke-dashoffset"
                  from="0"
                  to="-20"
                  dur="1.5s"
                  repeatCount="indefinite"
                />
              </line>
              {/* Destination marker */}
              <rect
                x={destCx - 4}
                y={destCy - 4}
                width={8}
                height={8}
                rx={1}
                fill={pathColor}
                opacity={0.5}
                transform={`rotate(45 ${destCx} ${destCy})`}
              >
                <animate attributeName="opacity" values="0.3;0.7;0.3" dur="2s" repeatCount="indefinite" />
              </rect>
            </g>
          )
        })}

        {/* Robots */}
        {robots.map((robot) => {
          const cx = scaleX(robot.position.x)
          const cy = scaleY(robot.position.y)
          const color = STATUS_COLORS[robot.status] ?? '#6b7280'
          const isHovered = hoveredRobot === robot.id
          const isActive = robot.status === 'active'
          const isSelectedBot = selectedRobot?.id === robot.id

          return (
            <g
              key={robot.id}
              style={{ cursor: 'pointer' }}
              onMouseEnter={() => setHoveredRobot(robot.id)}
              onMouseLeave={() => setHoveredRobot(null)}
              onClick={() => setSelectedRobot(isSelectedBot ? null : robot)}
            >
              {/* Outer pulse ring */}
              <circle cx={cx} cy={cy} r={14} fill="none" stroke={color} strokeWidth={0.6} opacity={0.2}>
                <animate attributeName="r" from="10" to="20" dur="2.5s" repeatCount="indefinite" />
                <animate attributeName="opacity" from="0.3" to="0" dur="2.5s" repeatCount="indefinite" />
              </circle>

              {/* Second pulse for active robots */}
              {isActive && (
                <circle cx={cx} cy={cy} r={14} fill="none" stroke={color} strokeWidth={0.4} opacity={0.15}>
                  <animate attributeName="r" from="8" to="18" dur="2s" begin="0.5s" repeatCount="indefinite" />
                  <animate attributeName="opacity" from="0.2" to="0" dur="2s" begin="0.5s" repeatCount="indefinite" />
                </circle>
              )}

              {/* Selection ring */}
              {isSelectedBot && (
                <circle cx={cx} cy={cy} r={16} fill="none" stroke="#3b82f6" strokeWidth={1.5} strokeDasharray="4 3">
                  <animateTransform
                    attributeName="transform"
                    type="rotate"
                    from={`0 ${cx} ${cy}`}
                    to={`360 ${cx} ${cy}`}
                    dur="4s"
                    repeatCount="indefinite"
                  />
                </circle>
              )}

              {/* Robot body - outer ring */}
              <circle
                cx={cx}
                cy={cy}
                r={isHovered ? 9 : 7.5}
                fill={color}
                opacity={0.2}
                filter={isActive ? 'url(#glow)' : undefined}
              />

              {/* Robot body - main circle */}
              <circle
                cx={cx}
                cy={cy}
                r={isHovered ? 7 : 6}
                fill={color}
                opacity={0.85}
                style={{ transition: 'r 0.2s ease, opacity 0.2s ease' }}
              >
                {isActive && (
                  <animate attributeName="r" from="5.5" to="6.5" dur="1.5s" repeatCount="indefinite" />
                )}
              </circle>

              {/* Inner highlight */}
              <circle cx={cx} cy={cy} r={3} fill="#ffffff" opacity={0.5} />

              {/* Status indicator dot */}
              <circle
                cx={cx + 5}
                cy={cy - 5}
                r={2}
                fill={color}
                stroke="#060610"
                strokeWidth={0.8}
              />

              {/* Robot name label */}
              <text
                x={cx}
                y={cy - 13}
                textAnchor="middle"
                fill="#e2e8f0"
                fontSize={isHovered ? 9 : 7.5}
                fontWeight="bold"
                fontFamily="monospace"
                style={{ transition: 'font-size 0.2s ease' }}
              >
                {robot.name}
              </text>

              {/* Battery bar */}
              <rect x={cx - 12} y={cy + 10} width={24} height={3} rx={1.5} fill="#1e293b" />
              <rect
                x={cx - 12}
                y={cy + 10}
                width={24 * Math.max(0, Math.min(1, robot.battery / 100))}
                height={3}
                rx={1.5}
                fill={robot.battery > 60 ? '#22c55e' : robot.battery > 25 ? '#eab308' : '#ef4444'}
              />
              <text
                x={cx + 16}
                y={cy + 13.5}
                textAnchor="start"
                fill="#64748b"
                fontSize={5}
                fontFamily="monospace"
              >
                {Math.round(robot.battery)}%
              </text>

              {/* Task label if active */}
              {robot.currentTaskName && isHovered && (
                <text
                  x={cx}
                  y={cy + 22}
                  textAnchor="middle"
                  fill="#94a3b8"
                  fontSize={6}
                  fontFamily="monospace"
                >
                  {robot.currentTaskName}
                </text>
              )}
            </g>
          )
        })}

        {/* Building title */}
        <text x={svgW / 2} y={svgH - 8} textAnchor="middle" fill="#1e293b" fontSize={7} fontFamily="monospace" letterSpacing={4}>
          ROBOOPS HOSPITAL - FLOOR 1
        </text>
      </svg>

      {/* 2D Robot info popup */}
      {selectedRobot && (
        <div
          className="absolute bg-[#0f1729]/95 border border-[#1e3a5f] rounded-lg p-3 min-w-[190px] backdrop-blur-sm shadow-2xl z-20 text-xs"
          style={{
            left: '50%',
            top: '50%',
            transform: 'translate(-50%, -50%)',
            borderColor: (STATUS_COLORS[selectedRobot.status] ?? '#6b7280') + '40',
          }}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-white font-semibold text-sm">{selectedRobot.name}</span>
            <button
              onClick={() => setSelectedRobot(null)}
              className="text-gray-400 hover:text-white px-1 text-xs"
            >
              X
            </button>
          </div>
          <div className="space-y-1.5">
            <div className="flex justify-between">
              <span className="text-gray-400">Status</span>
              <span className="font-medium capitalize" style={{ color: STATUS_COLORS[selectedRobot.status] }}>
                {selectedRobot.status}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Battery</span>
              <div className="flex items-center gap-1.5">
                <div className="w-10 h-1.5 bg-gray-700 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${selectedRobot.battery}%`,
                      backgroundColor: selectedRobot.battery > 60 ? '#22c55e' : selectedRobot.battery > 25 ? '#eab308' : '#ef4444',
                    }}
                  />
                </div>
                <span className="text-gray-300">{Math.round(selectedRobot.battery)}%</span>
              </div>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Speed</span>
              <span className="text-gray-300">{selectedRobot.speed.toFixed(1)} m/s</span>
            </div>
            {selectedRobot.location && (
              <div className="flex justify-between">
                <span className="text-gray-400">Location</span>
                <span className="text-gray-300 truncate max-w-[100px]">{selectedRobot.location}</span>
              </div>
            )}
            {selectedRobot.currentTaskName && (
              <div className="flex justify-between">
                <span className="text-gray-400">Task</span>
                <span className="text-blue-400 truncate max-w-[100px]">{selectedRobot.currentTaskName}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main LiveMap Component
// ---------------------------------------------------------------------------

export default function LiveMap() {
  const robots = useAppSelector((state) => state.robots.robots)
  const tasks = useAppSelector((state) => state.tasks.tasks)
  const [is3D, setIs3D] = useState(true)
  const [isExpanded, setIsExpanded] = useState(false)
  const [cameraResetTrigger, setCameraResetTrigger] = useState(0)
  const [orthoMode, setOrthoMode] = useState(false)
  const [collisionWarnings, setCollisionWarnings] = useState<CollisionWarning[]>([])
  const [selectedFloor, setSelectedFloor] = useState(1)
  const [showHeatmap, setShowHeatmap] = useState(false)
  const [showTrails, setShowTrails] = useState(true)

  const activeCount = robots.filter((r) => r.status === 'active').length
  const chargingCount = robots.filter((r) => r.status === 'charging').length

  // Listen for collision:warning WebSocket events
  useEffect(() => {
    const socket = getSocket()
    if (!socket) return

    const handleCollision = (data: CollisionWarning) => {
      setCollisionWarnings(prev => [...prev, data])
      // Auto-dismiss after 5 seconds
      setTimeout(() => {
        setCollisionWarnings(prev => prev.filter(w => w.timestamp !== data.timestamp))
      }, 5000)
    }

    socket.on('collision:warning', handleCollision)
    return () => { socket.off('collision:warning', handleCollision) }
  }, [])

  return (
    <div
      className={cn(
        'relative rounded-lg border border-border bg-card overflow-hidden',
        isExpanded ? 'fixed inset-4 z-50' : 'h-[480px]'
      )}
    >
      {/* Header bar */}
      <div className="absolute top-0 left-0 right-0 z-10 flex items-center justify-between px-4 py-2.5 bg-gradient-to-b from-card via-card/95 to-transparent">
        <div className="flex items-center gap-2">
          <div className="relative">
            <div className="h-2 w-2 rounded-full bg-green-500" />
            <div className="absolute inset-0 h-2 w-2 rounded-full bg-green-500 animate-ping opacity-75" />
          </div>
          <h3 className="text-sm font-semibold text-foreground">Digital Twin - Live Floor Map</h3>
          <div className="flex items-center gap-2 ml-2">
            <span className="text-[10px] text-muted-foreground font-mono bg-secondary/50 px-1.5 py-0.5 rounded">
              {robots.length} robots
            </span>
            {activeCount > 0 && (
              <span className="text-[10px] text-green-400 font-mono bg-green-500/10 px-1.5 py-0.5 rounded">
                {activeCount} active
              </span>
            )}
            {chargingCount > 0 && (
              <span className="text-[10px] text-blue-400 font-mono bg-blue-500/10 px-1.5 py-0.5 rounded flex items-center gap-0.5">
                <Zap className="h-2.5 w-2.5" />
                {chargingCount}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1">
          {/* Camera reset (3D only) */}
          {is3D && (
            <button
              onClick={() => setCameraResetTrigger((t) => t + 1)}
              className={cn(
                'flex items-center justify-center h-7 w-7 rounded-md transition-all',
                'bg-secondary/80 text-muted-foreground hover:text-foreground hover:bg-secondary'
              )}
              title="Reset camera"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}

          {/* Top-down view toggle (3D only) */}
          {is3D && (
            <button
              onClick={() => { setOrthoMode(!orthoMode); setCameraResetTrigger((t) => t + 1) }}
              className={cn(
                'flex items-center justify-center h-7 w-7 rounded-md transition-all',
                orthoMode
                  ? 'bg-cyan-500/20 text-cyan-400 hover:bg-cyan-500/30'
                  : 'bg-secondary/80 text-muted-foreground hover:text-foreground hover:bg-secondary'
              )}
              title={orthoMode ? 'Perspective view' : 'Top-down view'}
            >
              <Eye className="h-3.5 w-3.5" />
            </button>
          )}

          {/* Floor selector */}
          <div className="flex items-center gap-0.5 bg-secondary/60 rounded-md p-0.5">
            <Building2 className="h-3 w-3 text-muted-foreground ml-1" />
            {[1, 2, 3].map((floor) => (
              <button
                key={floor}
                onClick={() => setSelectedFloor(floor)}
                className={cn(
                  'px-2 py-1 text-[10px] font-semibold rounded transition-all',
                  selectedFloor === floor
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
                )}
                title={`Floor ${floor} - ${FLOOR_NAMES[floor]}`}
              >
                F{floor}
              </button>
            ))}
          </div>

          {/* Heatmap toggle */}
          {is3D && (
            <button
              onClick={() => setShowHeatmap(!showHeatmap)}
              className={cn(
                'flex items-center justify-center h-7 w-7 rounded-md transition-all',
                showHeatmap
                  ? 'bg-orange-500/20 text-orange-400 hover:bg-orange-500/30'
                  : 'bg-secondary/80 text-muted-foreground hover:text-foreground hover:bg-secondary'
              )}
              title={showHeatmap ? 'Hide heatmap' : 'Show task heatmap'}
            >
              <Flame className="h-3.5 w-3.5" />
            </button>
          )}

          {/* Trail toggle */}
          {is3D && (
            <button
              onClick={() => setShowTrails(!showTrails)}
              className={cn(
                'flex items-center justify-center h-7 w-7 rounded-md transition-all',
                showTrails
                  ? 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30'
                  : 'bg-secondary/80 text-muted-foreground hover:text-foreground hover:bg-secondary'
              )}
              title={showTrails ? 'Hide robot trails' : 'Show robot trails'}
            >
              <Route className="h-3.5 w-3.5" />
            </button>
          )}

          {/* 2D/3D toggle */}
          <button
            onClick={() => setIs3D(!is3D)}
            className={cn(
              'flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-all',
              'bg-secondary/80 text-muted-foreground hover:text-foreground hover:bg-secondary'
            )}
          >
            {is3D ? (
              <>
                <Box className="h-3.5 w-3.5" />
                3D
              </>
            ) : (
              <>
                <Layers className="h-3.5 w-3.5" />
                2D
              </>
            )}
          </button>

          {/* Expand/collapse */}
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className={cn(
              'flex items-center justify-center h-7 w-7 rounded-md transition-all',
              'bg-secondary/80 text-muted-foreground hover:text-foreground hover:bg-secondary'
            )}
          >
            {isExpanded ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Status legend */}
      <div className="absolute bottom-3 left-3 z-10 flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 rounded-lg bg-card/90 border border-border backdrop-blur-sm">
        {Object.entries(ROBOT_STATUS_COLORS).map(([status, color]) => (
          <div key={status} className="flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-full ring-1 ring-white/10"
              style={{ backgroundColor: color }}
            />
            <span className="text-[10px] text-muted-foreground capitalize font-medium">{status}</span>
          </div>
        ))}
      </div>

      {/* Interaction hint (3D) */}
      {is3D && (
        <div className="absolute bottom-3 right-3 z-10 px-2.5 py-1.5 rounded-md bg-card/80 border border-border backdrop-blur-sm">
          <span className="text-[9px] text-muted-foreground font-mono">
            Click robots for info | Scroll to zoom | Drag to orbit | Eye icon for top-down
          </span>
        </div>
      )}

      {/* Map content */}
      <div className="w-full h-full">
        {is3D ? (
          <Suspense
            fallback={
              <div className="flex items-center justify-center h-full bg-card">
                <div className="flex flex-col items-center gap-3">
                  <div className="h-8 w-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                  <span className="text-xs text-muted-foreground">Loading 3D scene...</span>
                </div>
              </div>
            }
          >
            <Canvas
              camera={{ position: [15, 20, 22], fov: 48 }}
              dpr={[1, 2]}
              shadows
              gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
            >
              <HospitalScene robots={robots} tasks={tasks} cameraResetTrigger={cameraResetTrigger} orthoMode={orthoMode} collisionWarnings={collisionWarnings} selectedFloor={selectedFloor} showHeatmap={showHeatmap} showTrails={showTrails} />
            </Canvas>
          </Suspense>
        ) : (
          <div className="flex items-center justify-center h-full p-4 pt-12">
            <Map2D robots={robots} tasks={tasks} />
          </div>
        )}
      </div>

      {/* Expanded overlay backdrop */}
      {isExpanded && (
        <div
          className="fixed inset-0 bg-black/60 -z-10"
          onClick={() => setIsExpanded(false)}
        />
      )}
    </div>
  )
}
