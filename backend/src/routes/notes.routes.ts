import { Router } from 'express'
import {
  getNotes,
  createNote,
  deleteNote,
  togglePinNote,
} from '../controllers/notes.controller'

const router = Router()

// GET    /              → list all notes (with optional filters)
router.get('/', getNotes)

// POST   /              → create a new note
router.post('/', createNote)

// DELETE /:id           → delete a note
router.delete('/:id', deleteNote)

// PATCH  /:id/pin       → toggle pin status
router.patch('/:id/pin', togglePinNote)

export default router
