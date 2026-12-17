const express = require('express')
const cors = require('cors')
require('dotenv').config()

const roomRoutes = require('./routes/roomRoutes')
const { updateBookingRoomStatus } = require('./controllers/roomController')
const { errorHandler, notFound } = require('./middlewares/errorHandler')
const pool = require('./db')

const app = express()
const PORT = process.env.PORT || 3002

app.use(cors())
app.use(express.json())

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1')
    res.json({
      status: 'healthy',
      service: 'room-service',
      timestamp: new Date().toISOString(),
    })
  } catch (err) {
    res.status(503).json({
      status: 'unhealthy',
      service: 'room-service',
      error: err.message,
    })
  }
})

// Routes
app.use('/api/rooms', roomRoutes)
app.patch('/internal/rooms/:id/status', updateBookingRoomStatus)

// 404 + Error handler
app.use(notFound)
app.use(errorHandler)

const start = async () => {
  try {
    await pool.query("ALTER TABLE rooms ADD COLUMN IF NOT EXISTS note TEXT NOT NULL DEFAULT ''")
    app.listen(PORT, () => {
      console.log(`Room Service running on port ${PORT}`)
    })
  } catch (err) {
    console.error('Startup error:', err.message)
    process.exit(1)
  }
}

start()
