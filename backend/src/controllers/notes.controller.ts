import { Request, Response } from 'express'
import { notesService } from '../services/notes.service'
import { successResponse, errorResponse } from '../utils/responses'
import { logger } from '../config/logger'
import type { NoteCategory } from '../services/notes.service'

const VALID_CATEGORIES: NoteCategory[] = ['general', 'robot', 'task', 'shift', 'maintenance', 'urgent']

/**
 * GET / - Retrieve notes with optional filters
 */
export const getNotes = (req: Request, res: Response): void => {
  try {
    const { category, robotId, pinned } = req.query

    const filters: { category?: NoteCategory; robotId?: string; pinned?: boolean } = {}
    if (category && typeof category === 'string') {
      if (VALID_CATEGORIES.includes(category as NoteCategory)) {
        filters.category = category as NoteCategory
      }
    }
    if (robotId && typeof robotId === 'string') {
      filters.robotId = robotId
    }
    if (pinned !== undefined && typeof pinned === 'string') {
      filters.pinned = pinned === 'true'
    }

    const notes = notesService.getNotes(Object.keys(filters).length > 0 ? filters : undefined)
    logger.info(`Fetched ${notes.length} notes`)
    res.json(successResponse(notes, 'Notes retrieved successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to fetch notes', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve notes', 500))
  }
}

/**
 * POST / - Create a new note
 */
export const createNote = (req: Request, res: Response): void => {
  try {
    const { author, authorRole, content, category, robotId, taskId, pinned } = req.body

    // Validate required fields
    const missingFields: string[] = []
    if (!author) missingFields.push('author')
    if (!authorRole) missingFields.push('authorRole')
    if (!content) missingFields.push('content')
    if (!category) missingFields.push('category')

    if (missingFields.length > 0) {
      res.status(400).json(
        errorResponse(`Missing required fields: ${missingFields.join(', ')}`, 400)
      )
      return
    }

    if (!VALID_CATEGORIES.includes(category)) {
      res.status(400).json(
        errorResponse(`Invalid category '${category}'. Valid categories: ${VALID_CATEGORIES.join(', ')}`, 400)
      )
      return
    }

    const note = notesService.addNote({
      author: author.trim(),
      authorRole: authorRole.trim(),
      content: content.trim(),
      category,
      robotId: robotId || undefined,
      taskId: taskId || undefined,
      pinned: pinned ?? false,
    })

    logger.info(`Note created: ${note.id}`)
    res.status(201).json(successResponse(note, 'Note created successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to create note', { error: message })
    res.status(500).json(errorResponse('Failed to create note', 500))
  }
}

/**
 * DELETE /:id - Delete a note
 */
export const deleteNote = (req: Request, res: Response): void => {
  try {
    const { id } = req.params
    const deleted = notesService.deleteNote(id)

    if (!deleted) {
      res.status(404).json(errorResponse(`Note with id '${id}' not found`, 404))
      return
    }

    logger.info(`Note deleted: ${id}`)
    res.json(successResponse(null, 'Note deleted successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to delete note', { error: message })
    res.status(500).json(errorResponse('Failed to delete note', 500))
  }
}

/**
 * PATCH /:id/pin - Toggle pin status
 */
export const togglePinNote = (req: Request, res: Response): void => {
  try {
    const { id } = req.params
    const note = notesService.togglePin(id)

    if (!note) {
      res.status(404).json(errorResponse(`Note with id '${id}' not found`, 404))
      return
    }

    logger.info(`Note pin toggled: ${id} -> ${note.pinned}`)
    res.json(successResponse(note, `Note ${note.pinned ? 'pinned' : 'unpinned'} successfully`))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to toggle note pin', { error: message })
    res.status(500).json(errorResponse('Failed to toggle note pin', 500))
  }
}
