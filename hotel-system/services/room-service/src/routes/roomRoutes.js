const express = require('express')
const router = express.Router()
const {
  getRooms,
  createRoom,
  updateRoom,
  updateRoomStatus,
  deleteRoom,
  aiGenerateRooms
} = require('../controllers/roomController')

// --- Rooms ---
router.get('/', getRooms)
router.post('/', createRoom)
router.post('/ai-generate', aiGenerateRooms) // AI Bulk Generation Endpoint
router.put('/:id', updateRoom)
router.patch('/:id/status', updateRoomStatus)
router.delete('/:id', deleteRoom)

module.exports = router
