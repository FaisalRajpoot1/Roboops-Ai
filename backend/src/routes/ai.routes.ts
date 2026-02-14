import { Router } from 'express'
import { chat, analyze, getSuggestions, getDecisions, getDecisionStats, parseTaskCommand, executeVoiceCommand, analyzeRobotVision, executeChatAction, getCoordinationLog } from '../controllers/ai.controller'

const router = Router()

// POST /api/ai/chat — Send a chat message to the AI copilot
router.post('/chat', chat)

// POST /api/ai/analyze — Analyze a specific task (root cause, recommendations)
router.post('/analyze', analyze)

// GET /api/ai/suggestions — Get proactive fleet suggestions
router.get('/suggestions', getSuggestions)

// GET /api/ai/decisions/stats — Get AI decision statistics (before /decisions to avoid route conflicts)
router.get('/decisions/stats', getDecisionStats)

// GET /api/ai/decisions — Get AI decision log
router.get('/decisions', getDecisions)

// POST /api/ai/parse-task — Parse a natural language task command
router.post('/parse-task', parseTaskCommand)

// POST /api/ai/voice-command — Parse and execute a voice command
router.post('/voice-command', executeVoiceCommand)

// POST /api/ai/execute-action — Execute an action suggested by AI chat
router.post('/execute-action', executeChatAction)

// POST /api/ai/analyze-vision — Analyze robot camera view
router.post('/analyze-vision', analyzeRobotVision)

// GET /api/ai/coordination-log — Get AI fleet coordination decisions
router.get('/coordination-log', getCoordinationLog)

export default router
