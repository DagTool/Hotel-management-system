const express = require('express')
const cors = require('cors')
require('dotenv').config()

const historyRoutes = require('./routes/historyRoutes')
const { errorHandler, notFound } = require('./middlewares/errorHandler')
const pool = require('./db')

const app = express()
const PORT = process.env.PORT || 3007

app.use(cors())
app.use(express.json())

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1')
    res.json({
      status: 'healthy',
      service: 'history-service',
      timestamp: new Date().toISOString(),
    })
  } catch (err) {
    res.status(503).json({
      status: 'unhealthy',
      service: 'history-service',
      error: err.message,
    })
  }
})

app.use('/api/histories', historyRoutes)

app.use(notFound)
app.use(errorHandler)

const start = async () => {
  try {
    await pool.query('SELECT 1')
    app.listen(PORT, () => {
      console.log(`History Service running on port ${PORT}`)
    })
  } catch (err) {
    console.error('Startup error (History Service):', err.message)
    process.exit(1)
  }
}

start()
