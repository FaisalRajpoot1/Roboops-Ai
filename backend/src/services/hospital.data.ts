import type { Position } from '../types/robot.types'

// ---------------------------------------------------------------------------
// Hospital map definition
// ---------------------------------------------------------------------------

export interface Room {
  id: string
  name: string
  position: Position
  type: 'patient' | 'special'
  floor?: number
}

export interface Elevator {
  id: string
  name: string
  position: Position
  connectsFloors: number[]
}

export interface FloorData {
  floor: number
  name: string
  rooms: Room[]
  chargingStations: ChargingStation[]
  corridors: Corridor[]
}

export interface ChargingStation {
  id: string
  name: string
  position: Position
}

export interface Corridor {
  id: string
  name: string
  start: Position
  end: Position
}

export interface HospitalMap {
  width: number
  height: number
  rooms: Room[]
  chargingStations: ChargingStation[]
  corridors: Corridor[]
}

export const HOSPITAL_MAP: HospitalMap = {
  width: 50,
  height: 30,
  rooms: [
    { id: 'room-101', name: 'Room 101', position: { x: 5, y: 25, z: 0 }, type: 'patient' },
    { id: 'room-102', name: 'Room 102', position: { x: 10, y: 25, z: 0 }, type: 'patient' },
    { id: 'room-103', name: 'Room 103', position: { x: 15, y: 25, z: 0 }, type: 'patient' },
    { id: 'room-104', name: 'Room 104', position: { x: 20, y: 25, z: 0 }, type: 'patient' },
    { id: 'room-105', name: 'Room 105', position: { x: 25, y: 25, z: 0 }, type: 'patient' },
    { id: 'room-106', name: 'Room 106', position: { x: 30, y: 25, z: 0 }, type: 'patient' },
    { id: 'room-107', name: 'Room 107', position: { x: 35, y: 25, z: 0 }, type: 'patient' },
    { id: 'room-108', name: 'Room 108', position: { x: 5, y: 20, z: 0 }, type: 'patient' },
    { id: 'room-109', name: 'Room 109', position: { x: 10, y: 20, z: 0 }, type: 'patient' },
    { id: 'room-110', name: 'Room 110', position: { x: 15, y: 20, z: 0 }, type: 'patient' },
    { id: 'pharmacy', name: 'Pharmacy', position: { x: 40, y: 25, z: 0 }, type: 'special' },
    { id: 'laboratory', name: 'Laboratory', position: { x: 40, y: 5, z: 0 }, type: 'special' },
    { id: 'nurse-station', name: 'Nurse Station', position: { x: 25, y: 15, z: 0 }, type: 'special' },
    { id: 'emergency', name: 'Emergency Ward', position: { x: 45, y: 15, z: 0 }, type: 'special' },
    { id: 'operating-room', name: 'Operating Room', position: { x: 35, y: 5, z: 0 }, type: 'special' },
    { id: 'radiology', name: 'Radiology', position: { x: 20, y: 5, z: 0 }, type: 'special' },
    { id: 'cafeteria', name: 'Cafeteria', position: { x: 10, y: 5, z: 0 }, type: 'special' },
    { id: 'storage', name: 'Supply Storage', position: { x: 45, y: 20, z: 0 }, type: 'special' },
  ],
  chargingStations: [
    { id: 'cs-1', name: 'Charging Station 1', position: { x: 5, y: 3, z: 0 } },
    { id: 'cs-2', name: 'Charging Station 2', position: { x: 25, y: 3, z: 0 } },
    { id: 'cs-3', name: 'Charging Station 3', position: { x: 45, y: 3, z: 0 } },
  ],
  corridors: [
    { id: 'corridor-a', name: 'Corridor A', start: { x: 0, y: 15, z: 0 }, end: { x: 50, y: 15, z: 0 } },
    { id: 'corridor-b', name: 'Corridor B', start: { x: 25, y: 0, z: 0 }, end: { x: 25, y: 30, z: 0 } },
  ],
}

// ---------------------------------------------------------------------------
// Multi-floor data
// ---------------------------------------------------------------------------

const FLOOR_2_ROOMS: Room[] = [
  { id: 'surgery-1', name: 'Surgery Suite 1', position: { x: 10, y: 25, z: 0 }, type: 'special', floor: 2 },
  { id: 'surgery-2', name: 'Surgery Suite 2', position: { x: 20, y: 25, z: 0 }, type: 'special', floor: 2 },
  { id: 'radiology-center', name: 'Radiology Center', position: { x: 30, y: 25, z: 0 }, type: 'special', floor: 2 },
  { id: 'icu', name: 'ICU', position: { x: 40, y: 25, z: 0 }, type: 'special', floor: 2 },
  { id: 'recovery-ward', name: 'Recovery Ward', position: { x: 25, y: 15, z: 0 }, type: 'special', floor: 2 },
  { id: 'pre-op', name: 'Pre-Op Room', position: { x: 15, y: 5, z: 0 }, type: 'special', floor: 2 },
]

const FLOOR_3_ROOMS: Room[] = [
  { id: 'admin-office', name: 'Admin Office', position: { x: 10, y: 25, z: 0 }, type: 'special', floor: 3 },
  { id: 'main-storage', name: 'Main Storage', position: { x: 25, y: 25, z: 0 }, type: 'special', floor: 3 },
  { id: 'medical-records', name: 'Medical Records', position: { x: 40, y: 25, z: 0 }, type: 'special', floor: 3 },
  { id: 'staff-lounge', name: 'Staff Lounge', position: { x: 15, y: 5, z: 0 }, type: 'special', floor: 3 },
  { id: 'conference', name: 'Conference Room', position: { x: 35, y: 5, z: 0 }, type: 'special', floor: 3 },
]

export const ELEVATORS: Elevator[] = [
  { id: 'elevator-1', name: 'Elevator A', position: { x: 15, y: 15, z: 0 }, connectsFloors: [1, 2, 3] },
  { id: 'elevator-2', name: 'Elevator B', position: { x: 35, y: 15, z: 0 }, connectsFloors: [1, 2, 3] },
]

export const FLOORS: FloorData[] = [
  {
    floor: 1,
    name: 'Patient Care',
    rooms: HOSPITAL_MAP.rooms.map(r => ({ ...r, floor: 1 })),
    chargingStations: HOSPITAL_MAP.chargingStations,
    corridors: HOSPITAL_MAP.corridors,
  },
  {
    floor: 2,
    name: 'Surgery & Imaging',
    rooms: FLOOR_2_ROOMS,
    chargingStations: [
      { id: 'cs-2-1', name: 'Charging Station 2-1', position: { x: 5, y: 3, z: 0 } },
    ],
    corridors: [
      { id: 'corridor-2a', name: 'Corridor 2A', start: { x: 0, y: 15, z: 0 }, end: { x: 50, y: 15, z: 0 } },
    ],
  },
  {
    floor: 3,
    name: 'Admin & Storage',
    rooms: FLOOR_3_ROOMS,
    chargingStations: [
      { id: 'cs-3-1', name: 'Charging Station 3-1', position: { x: 25, y: 3, z: 0 } },
    ],
    corridors: [
      { id: 'corridor-3a', name: 'Corridor 3A', start: { x: 0, y: 15, z: 0 }, end: { x: 50, y: 15, z: 0 } },
    ],
  },
]

// ---------------------------------------------------------------------------
// All named locations (rooms + charging stations + corridor midpoints)
// ---------------------------------------------------------------------------

interface NamedLocation {
  name: string
  position: Position
}

const ALL_LOCATIONS: NamedLocation[] = [
  ...HOSPITAL_MAP.rooms.map((r) => ({ name: r.name, position: r.position })),
  ...FLOOR_2_ROOMS.map((r) => ({ name: r.name, position: r.position })),
  ...FLOOR_3_ROOMS.map((r) => ({ name: r.name, position: r.position })),
  ...HOSPITAL_MAP.chargingStations.map((cs) => ({ name: cs.name, position: cs.position })),
  ...HOSPITAL_MAP.corridors.map((c) => ({
    name: c.name,
    position: {
      x: (c.start.x + c.end.x) / 2,
      y: (c.start.y + c.end.y) / 2,
      z: 0,
    },
  })),
]

// ---------------------------------------------------------------------------
// Utility functions
// ---------------------------------------------------------------------------

/**
 * Euclidean distance between two positions (2D, ignoring z).
 */
export function getDistance(a: Position, b: Position): number {
  const dx = a.x - b.x
  const dy = a.y - b.y
  return Math.sqrt(dx * dx + dy * dy)
}

/**
 * Get the position of a named location (case-insensitive partial match).
 * Falls back to the center of the map if the location is not found.
 */
export function getLocationPosition(locationName: string): Position {
  const lower = locationName.toLowerCase()

  // Exact match first
  const exact = ALL_LOCATIONS.find((l) => l.name.toLowerCase() === lower)
  if (exact) return { ...exact.position }

  // Partial / includes match
  const partial = ALL_LOCATIONS.find((l) => l.name.toLowerCase().includes(lower) || lower.includes(l.name.toLowerCase()))
  if (partial) return { ...partial.position }

  // Fallback: center of the map
  return { x: HOSPITAL_MAP.width / 2, y: HOSPITAL_MAP.height / 2, z: 0 }
}

/**
 * Find the name of the nearest named location to a given position.
 * Useful for deriving a human-readable label from raw coordinates.
 */
export function getLocationName(position: Position): string {
  let closest = ALL_LOCATIONS[0]
  let minDist = getDistance(position, closest.position)

  for (let i = 1; i < ALL_LOCATIONS.length; i++) {
    const d = getDistance(position, ALL_LOCATIONS[i].position)
    if (d < minDist) {
      minDist = d
      closest = ALL_LOCATIONS[i]
    }
  }

  // If the robot is within 3 units of a location, report that location.
  // Otherwise say "Near <location>"
  if (minDist <= 3) {
    return closest.name
  }
  return `Near ${closest.name}`
}

/**
 * Get all location names suitable for task pickup / delivery.
 */
export function getAllDeliveryLocations(): string[] {
  return [
    ...HOSPITAL_MAP.rooms.map((r) => r.name),
    ...FLOOR_2_ROOMS.map((r) => r.name),
    ...FLOOR_3_ROOMS.map((r) => r.name),
  ]
}

/**
 * Pick a random element from an array.
 */
export function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}

/**
 * Pick a random position on a corridor (useful for patrol / idle wandering).
 */
export function randomCorridorPosition(): Position {
  const corridor = pickRandom(HOSPITAL_MAP.corridors)
  const t = Math.random()
  return {
    x: corridor.start.x + (corridor.end.x - corridor.start.x) * t,
    y: corridor.start.y + (corridor.end.y - corridor.start.y) * t,
    z: 0,
  }
}

/**
 * Find the nearest charging station position.
 */
export function nearestChargingStation(position: Position): Position {
  let closest = HOSPITAL_MAP.chargingStations[0]
  let minDist = getDistance(position, closest.position)

  for (let i = 1; i < HOSPITAL_MAP.chargingStations.length; i++) {
    const d = getDistance(position, HOSPITAL_MAP.chargingStations[i].position)
    if (d < minDist) {
      minDist = d
      closest = HOSPITAL_MAP.chargingStations[i]
    }
  }

  return { ...closest.position }
}

/**
 * Get floor data for a given floor number.
 */
export function getFloorData(floor: number): FloorData | undefined {
  return FLOORS.find(f => f.floor === floor)
}

/**
 * Find the nearest elevator to a given position.
 */
export function nearestElevator(position: Position): Elevator {
  let closest = ELEVATORS[0]
  let minDist = getDistance(position, closest.position)
  for (let i = 1; i < ELEVATORS.length; i++) {
    const d = getDistance(position, ELEVATORS[i].position)
    if (d < minDist) { minDist = d; closest = ELEVATORS[i] }
  }
  return closest
}

/**
 * Determine which floor a location belongs to (by name).
 * Defaults to floor 1 if not found.
 */
export function getLocationFloor(locationName: string): number {
  const lower = locationName.toLowerCase()
  for (const floor of FLOORS) {
    if (floor.rooms.some(r => r.name.toLowerCase().includes(lower) || lower.includes(r.name.toLowerCase()))) {
      return floor.floor
    }
  }
  return 1
}
