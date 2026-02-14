import { simulation } from './simulation.service'
import type { Robot } from '../types/robot.types'
import { HOSPITAL_MAP, getLocationName } from './hospital.data'

interface SceneDescription {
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

class CameraSimulationService {
  generateScene(robotId: string): SceneDescription | null {
    const robot = simulation.getRobot(robotId)
    if (!robot) return null

    const allRobots = simulation.getRobots()
    const nearbyRobots = allRobots
      .filter(r => r.id !== robotId)
      .map(r => ({
        name: r.name,
        distance: Math.sqrt(
          Math.pow(r.position.x - robot.position.x, 2) +
          Math.pow(r.position.y - robot.position.y, 2)
        ),
        status: r.status,
      }))
      .filter(r => r.distance < 10)
      .sort((a, b) => a.distance - b.distance)

    const nearbyRooms = HOSPITAL_MAP.rooms
      .filter(room => {
        const dist = Math.sqrt(
          Math.pow(room.position.x - robot.position.x, 2) +
          Math.pow(room.position.y - robot.position.y, 2)
        )
        return dist < 8
      })
      .map(r => r.name)

    const corridorProximity = HOSPITAL_MAP.corridors.some(c => {
      const midX = (c.start.x + c.end.x) / 2
      const midY = (c.start.y + c.end.y) / 2
      return Math.sqrt(
        Math.pow(midX - robot.position.x, 2) +
        Math.pow(midY - robot.position.y, 2)
      ) < 5
    })

    const chargingStationNearby = HOSPITAL_MAP.chargingStations.some(cs => {
      return Math.sqrt(
        Math.pow(cs.position.x - robot.position.x, 2) +
        Math.pow(cs.position.y - robot.position.y, 2)
      ) < 5
    })

    const hazards: string[] = []
    if (nearbyRobots.some(r => r.distance < 3)) hazards.push('Robot in close proximity - collision risk')
    if (corridorProximity) hazards.push('Corridor intersection ahead - check for foot traffic')
    if (robot.battery < 20) hazards.push('Critical battery level - may stall on route')
    if (robot.speed > 0.5) hazards.push('High speed in hospital zone - consider reducing')

    const envParts: string[] = []
    envParts.push(`${robot.name} is at ${getLocationName(robot.position)}`)
    envParts.push(`Status: ${robot.status}, Speed: ${robot.speed}m/s, Battery: ${robot.battery}%`)
    if (nearbyRooms.length > 0) envParts.push(`Nearby rooms: ${nearbyRooms.join(', ')}`)
    if (nearbyRobots.length > 0) envParts.push(`Other robots nearby: ${nearbyRobots.map(r => `${r.name} (${r.distance.toFixed(1)}m, ${r.status})`).join(', ')}`)
    if (corridorProximity) envParts.push('Near corridor intersection')
    if (chargingStationNearby) envParts.push('Charging station within range')

    return {
      robotId: robot.id,
      robotName: robot.name,
      location: getLocationName(robot.position),
      position: { x: robot.position.x, y: robot.position.y },
      nearbyRooms,
      nearbyRobots,
      corridorProximity,
      chargingStationNearby,
      environmentDescription: envParts.join('. '),
      hazards,
      timestamp: new Date().toISOString(),
    }
  }
}

export const cameraSimulation = new CameraSimulationService()
