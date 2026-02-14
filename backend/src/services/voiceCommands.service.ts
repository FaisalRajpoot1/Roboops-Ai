import { simulation } from './simulation.service'
import { logger } from '../config/logger'

interface VoiceCommandResult {
  success: boolean
  action: string
  message: string
  data?: unknown
}

class VoiceCommandService {
  async executeCommand(parsed: {
    action: string
    parameters: Record<string, string>
  }): Promise<VoiceCommandResult> {
    const { action, parameters } = parsed

    switch (action) {
      case 'stop_all':
        return this.stopAll()
      case 'stop_robot':
        return this.stopRobot(parameters.robotId || parameters.robotName)
      case 'charge_robot':
        return this.chargeRobot(parameters.robotId || parameters.robotName)
      case 'resume_all':
        return this.resumeAll()
      case 'fleet_status':
        return this.getFleetStatus()
      case 'create_task':
        return this.createTask(parameters)
      default:
        return { success: false, action, message: 'Unknown command' }
    }
  }

  private stopAll(): VoiceCommandResult {
    const robots = simulation.getRobots()
    let stopped = 0
    for (const robot of robots) {
      if (robot.status === 'active' || robot.status === 'idle') {
        simulation.updateRobot(robot.id, { status: 'idle', speed: 0 })
        stopped++
      }
    }
    simulation.pause()
    return {
      success: true,
      action: 'stop_all',
      message: `Paused simulation and stopped ${stopped} robot(s)`,
      data: { stoppedCount: stopped },
    }
  }

  private stopRobot(identifier: string): VoiceCommandResult {
    const robots = simulation.getRobots()
    const robot = robots.find(
      r => r.id === identifier || r.name.toLowerCase() === identifier.toLowerCase()
    )
    if (!robot) {
      return { success: false, action: 'stop_robot', message: `Robot "${identifier}" not found` }
    }
    simulation.updateRobot(robot.id, { status: 'idle', speed: 0 })
    return {
      success: true,
      action: 'stop_robot',
      message: `${robot.name} stopped`,
      data: { robotId: robot.id, robotName: robot.name },
    }
  }

  private chargeRobot(identifier: string): VoiceCommandResult {
    const robots = simulation.getRobots()
    const robot = robots.find(
      r => r.id === identifier || r.name.toLowerCase() === identifier.toLowerCase()
    )
    if (!robot) {
      return { success: false, action: 'charge_robot', message: `Robot "${identifier}" not found` }
    }
    simulation.updateRobot(robot.id, { status: 'charging', speed: 0 })
    return {
      success: true,
      action: 'charge_robot',
      message: `${robot.name} sent to charging`,
      data: { robotId: robot.id, robotName: robot.name },
    }
  }

  private resumeAll(): VoiceCommandResult {
    simulation.resume()
    return {
      success: true,
      action: 'resume_all',
      message: 'Simulation resumed',
    }
  }

  private getFleetStatus(): VoiceCommandResult {
    const robots = simulation.getRobots()
    const active = robots.filter(r => r.status === 'active').length
    const idle = robots.filter(r => r.status === 'idle').length
    const charging = robots.filter(r => r.status === 'charging').length
    const error = robots.filter(r => r.status === 'error').length

    return {
      success: true,
      action: 'fleet_status',
      message: `Fleet: ${active} active, ${idle} idle, ${charging} charging, ${error} error out of ${robots.length} robots`,
      data: { active, idle, charging, error, total: robots.length },
    }
  }

  private createTask(parameters: Record<string, string>): VoiceCommandResult {
    try {
      const task = simulation.createTask({
        type: (parameters.taskType as any) || 'supplies',
        priority: (parameters.priority as any) || 'medium',
        pickupLocation: parameters.pickupLocation || 'Supply Storage',
        deliveryLocation: parameters.deliveryLocation || 'Room 101',
        specialInstructions: 'Created via voice command',
      })
      return {
        success: true,
        action: 'create_task',
        message: `Task created: ${task.type} from ${task.pickupLocation} to ${task.deliveryLocation}`,
        data: { taskId: task.id, task },
      }
    } catch (err) {
      logger.error('Voice command create task failed', { error: err })
      return { success: false, action: 'create_task', message: 'Failed to create task' }
    }
  }
}

export const voiceCommands = new VoiceCommandService()
