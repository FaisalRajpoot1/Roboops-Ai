import { v4 as uuidv4 } from 'uuid'
import { logger } from '../config/logger'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type NoteCategory = 'general' | 'robot' | 'task' | 'shift' | 'maintenance' | 'urgent'

export interface OperatorNote {
  id: string
  author: string
  authorRole: string
  content: string
  category: NoteCategory
  robotId?: string
  taskId?: string
  pinned: boolean
  createdAt: string
  updatedAt: string
}

export interface CreateNotePayload {
  author: string
  authorRole: string
  content: string
  category: NoteCategory
  robotId?: string
  taskId?: string
  pinned?: boolean
}

export interface NoteFilters {
  category?: NoteCategory
  robotId?: string
  pinned?: boolean
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const MAX_NOTES = 100

// ---------------------------------------------------------------------------
// Notes Service — Singleton
// ---------------------------------------------------------------------------

class NotesService {
  private static instance: NotesService | null = null
  private notes: OperatorNote[] = []

  static getInstance(): NotesService {
    if (!NotesService.instance) {
      NotesService.instance = new NotesService()
    }
    return NotesService.instance
  }

  private constructor() {
    this.seedNotes()
    logger.info('NotesService initialized with seed data')
  }

  private seedNotes(): void {
    const now = new Date()

    this.notes = [
      {
        id: `note-${uuidv4().slice(0, 8)}`,
        author: 'Dr. Sarah Chen',
        authorRole: 'Admin',
        content: 'Bot-03 making unusual noise near left wheel. Check during next maintenance.',
        category: 'maintenance',
        robotId: 'bot-03',
        pinned: true,
        createdAt: new Date(now.getTime() - 2 * 60 * 60_000).toISOString(),
        updatedAt: new Date(now.getTime() - 2 * 60 * 60_000).toISOString(),
      },
      {
        id: `note-${uuidv4().slice(0, 8)}`,
        author: 'Nurse Mike Rivera',
        authorRole: 'Operator',
        content: 'New medication schedule starts Monday. Update recurring tasks.',
        category: 'shift',
        pinned: false,
        createdAt: new Date(now.getTime() - 5 * 60 * 60_000).toISOString(),
        updatedAt: new Date(now.getTime() - 5 * 60 * 60_000).toISOString(),
      },
      {
        id: `note-${uuidv4().slice(0, 8)}`,
        author: 'Nurse Emily Park',
        authorRole: 'Operator',
        content: 'Room 302 patient prefers deliveries after 3pm.',
        category: 'general',
        pinned: false,
        createdAt: new Date(now.getTime() - 8 * 60 * 60_000).toISOString(),
        updatedAt: new Date(now.getTime() - 8 * 60 * 60_000).toISOString(),
      },
    ]
  }

  // -----------------------------------------------------------------------
  // Public API
  // -----------------------------------------------------------------------

  addNote(payload: CreateNotePayload): OperatorNote {
    // Enforce maximum
    if (this.notes.length >= MAX_NOTES) {
      // Remove oldest unpinned note
      const oldestUnpinnedIdx = [...this.notes]
        .reverse()
        .findIndex((n) => !n.pinned)
      if (oldestUnpinnedIdx !== -1) {
        const realIdx = this.notes.length - 1 - oldestUnpinnedIdx
        this.notes.splice(realIdx, 1)
      } else {
        // All pinned — remove last
        this.notes.pop()
      }
    }

    const now = new Date().toISOString()
    const note: OperatorNote = {
      id: `note-${uuidv4().slice(0, 8)}`,
      author: payload.author,
      authorRole: payload.authorRole,
      content: payload.content,
      category: payload.category,
      robotId: payload.robotId,
      taskId: payload.taskId,
      pinned: payload.pinned ?? false,
      createdAt: now,
      updatedAt: now,
    }

    this.notes.unshift(note)
    logger.info(`Note added: ${note.id} by ${note.author}`)
    return note
  }

  deleteNote(id: string): boolean {
    const idx = this.notes.findIndex((n) => n.id === id)
    if (idx === -1) return false
    this.notes.splice(idx, 1)
    logger.info(`Note deleted: ${id}`)
    return true
  }

  togglePin(id: string): OperatorNote | null {
    const note = this.notes.find((n) => n.id === id)
    if (!note) return null
    note.pinned = !note.pinned
    note.updatedAt = new Date().toISOString()
    logger.info(`Note ${id} pin toggled to ${note.pinned}`)
    return note
  }

  getNotes(filters?: NoteFilters): OperatorNote[] {
    let result = [...this.notes]

    if (filters) {
      if (filters.category) {
        result = result.filter((n) => n.category === filters.category)
      }
      if (filters.robotId) {
        result = result.filter((n) => n.robotId === filters.robotId)
      }
      if (filters.pinned !== undefined) {
        result = result.filter((n) => n.pinned === filters.pinned)
      }
    }

    // Pinned first, then by createdAt desc
    result.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    })

    return result
  }

  getRecentNotes(limit: number): OperatorNote[] {
    return this.getNotes().slice(0, limit)
  }
}

// ---------------------------------------------------------------------------
// Export singleton
// ---------------------------------------------------------------------------

export const notesService = NotesService.getInstance()
export default notesService
