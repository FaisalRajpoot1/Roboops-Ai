import { Request, Response } from 'express'
import { geminiAI } from '../services/geminiAI.service'
import { geminiDecision } from '../services/geminiDecision.service'
import { voiceCommands } from '../services/voiceCommands.service'
import { cameraSimulation } from '../services/cameraSimulation.service'
import { simulation } from '../services/simulation.service'
import { successResponse, errorResponse } from '../utils/responses'
import { logger } from '../config/logger'
import type { ChatMessage } from '../types/ai.types'
import type { CoordinationDecision } from '../services/geminiAI.service'

/**
 * POST /api/ai/chat
 * Body: { message: string, history?: ChatMessage[] }
 */
export async function chat(req: Request, res: Response): Promise<void> {
  try {
    const { message, history } = req.body as {
      message?: string
      history?: ChatMessage[]
    }

    if (!message || typeof message !== 'string' || message.trim().length === 0) {
      res.status(400).json(errorResponse('Message is required and must be a non-empty string', 400))
      return
    }

    // Validate history if provided
    const validHistory: ChatMessage[] = []
    if (Array.isArray(history)) {
      for (const msg of history) {
        if (
          msg &&
          typeof msg.content === 'string' &&
          (msg.role === 'user' || msg.role === 'assistant')
        ) {
          validHistory.push({ role: msg.role, content: msg.content })
        }
      }
    }

    logger.info('AI chat request', { messageLength: message.length, historyLength: validHistory.length })

    const response = await geminiAI.chat(message.trim(), validHistory)

    res.json(successResponse(response, 'AI response generated'))
  } catch (err) {
    logger.error('AI chat error', { error: err })
    res.status(500).json(errorResponse('Failed to generate AI response'))
  }
}

/**
 * POST /api/ai/analyze
 * Body: { taskId: string }
 */
export async function analyze(req: Request, res: Response): Promise<void> {
  try {
    const { taskId } = req.body as { taskId?: string }

    if (!taskId || typeof taskId !== 'string' || taskId.trim().length === 0) {
      res.status(400).json(errorResponse('taskId is required and must be a non-empty string', 400))
      return
    }

    logger.info('AI task analysis request', { taskId })

    const response = await geminiAI.analyzeTask(taskId.trim())

    res.json(successResponse(response, 'Task analysis generated'))
  } catch (err) {
    logger.error('AI analyze error', { error: err })
    res.status(500).json(errorResponse('Failed to generate task analysis'))
  }
}

/**
 * GET /api/ai/suggestions
 */
export async function getSuggestions(_req: Request, res: Response): Promise<void> {
  try {
    logger.debug('AI suggestions request')

    const suggestions = await geminiAI.getSuggestions()

    res.json(successResponse(suggestions, 'Proactive suggestions generated'))
  } catch (err) {
    logger.error('AI suggestions error', { error: err })
    res.status(500).json(errorResponse('Failed to generate suggestions'))
  }
}

/**
 * GET /api/ai/decisions
 * Query: { limit?: number }
 */
export async function getDecisions(req: Request, res: Response): Promise<void> {
  try {
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : undefined
    const decisions = geminiDecision.getDecisionLog(limit)

    res.json(successResponse(decisions, 'AI decision log retrieved'))
  } catch (err) {
    logger.error('AI decisions error', { error: err })
    res.status(500).json(errorResponse('Failed to retrieve AI decisions'))
  }
}

/**
 * GET /api/ai/decisions/stats
 */
export async function getDecisionStats(_req: Request, res: Response): Promise<void> {
  try {
    const stats = geminiDecision.getDecisionStats()

    res.json(successResponse(stats, 'AI decision statistics retrieved'))
  } catch (err) {
    logger.error('AI decision stats error', { error: err })
    res.status(500).json(errorResponse('Failed to retrieve AI decision statistics'))
  }
}

/**
 * POST /api/ai/parse-task
 * Body: { command: string }
 */
export async function parseTaskCommand(req: Request, res: Response): Promise<void> {
  try {
    const { command } = req.body as { command?: string }

    if (!command || typeof command !== 'string' || command.trim().length === 0) {
      res.status(400).json(errorResponse('Command is required and must be a non-empty string', 400))
      return
    }

    logger.info('AI parse task command request', { command: command.trim() })

    const parsed = await geminiAI.parseTaskCommand(command.trim())

    res.json(successResponse(parsed, 'Task command parsed'))
  } catch (err) {
    logger.error('AI parse task command error', { error: err })
    res.status(500).json(errorResponse('Failed to parse task command'))
  }
}

/**
 * POST /api/ai/voice-command
 * Body: { transcript: string }
 */
export async function executeVoiceCommand(req: Request, res: Response): Promise<void> {
  try {
    const { transcript } = req.body as { transcript?: string }

    if (!transcript || typeof transcript !== 'string' || transcript.trim().length === 0) {
      res.status(400).json(errorResponse('Transcript is required and must be a non-empty string', 400))
      return
    }

    logger.info('AI voice command request', { transcript: transcript.trim() })

    const parsed = await geminiAI.parseVoiceCommand(transcript.trim())

    let executionResult = null
    if (parsed.action !== 'unknown' && parsed.confidence >= 0.5) {
      executionResult = await voiceCommands.executeCommand(parsed)
    }

    res.json(successResponse({
      parsed,
      executionResult,
    }, 'Voice command processed'))
  } catch (err) {
    logger.error('AI voice command error', { error: err })
    res.status(500).json(errorResponse('Failed to process voice command'))
  }
}

/**
 * POST /api/ai/execute-action
 * Body: { action: string, robotId: string }
 */
export async function executeChatAction(req: Request, res: Response): Promise<void> {
  try {
    const { action, robotId } = req.body as { action?: string; robotId?: string }
    if (!action || !robotId) {
      res.status(400).json(errorResponse('action and robotId are required', 400))
      return
    }
    const result = await geminiAI.executeAction(action, robotId)
    res.json(successResponse(result, result.message))
  } catch (err) {
    logger.error('Execute chat action error', { error: err })
    res.status(500).json(errorResponse('Failed to execute action'))
  }
}

/**
 * POST /api/ai/analyze-vision
 * Body: { robotId: string }
 */
export async function analyzeRobotVision(req: Request, res: Response): Promise<void> {
  try {
    const { robotId } = req.body as { robotId?: string }

    if (!robotId || typeof robotId !== 'string' || robotId.trim().length === 0) {
      res.status(400).json(errorResponse('robotId is required and must be a non-empty string', 400))
      return
    }

    const scene = cameraSimulation.generateScene(robotId.trim())
    if (!scene) {
      res.status(404).json(errorResponse(`Robot "${robotId}" not found`, 404))
      return
    }

    const robot = simulation.getRobot(robotId.trim())!

    logger.info('AI vision analysis request', { robotId })

    const analysis = await geminiAI.analyzeVision(scene.environmentDescription, {
      robotName: robot.name,
      status: robot.status,
      battery: robot.battery,
      speed: robot.speed,
      location: scene.location,
      currentTask: robot.currentTaskName,
    })

    res.json(successResponse({
      scene,
      analysis,
    }, 'Vision analysis generated'))
  } catch (err) {
    logger.error('AI vision analysis error', { error: err })
    res.status(500).json(errorResponse('Failed to generate vision analysis'))
  }
}

/**
 * GET /api/ai/coordination-log
 * Returns recent AI coordination decisions for multi-robot task assignment
 */
export async function getCoordinationLog(_req: Request, res: Response): Promise<void> {
  try {
    const log: CoordinationDecision[] = simulation.getCoordinationLog()
    res.json(successResponse(log, 'Coordination log retrieved'))
  } catch (err) {
    logger.error('Coordination log error', { error: err })
    res.status(500).json(errorResponse('Failed to retrieve coordination log'))
  }
}
