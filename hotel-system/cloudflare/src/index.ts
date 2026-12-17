import { Hono } from 'hono'
import { secureHeaders } from 'hono/secure-headers'
import { ApiError, isInvalidInput } from './http'
import { requireAuth, withDatabase } from './middleware'
import { auth } from './routes/auth'
import { bookings } from './routes/bookings'
import { guests } from './routes/guests'
import { history } from './routes/history'
import { hotels } from './routes/hotels'
import { payments } from './routes/payments'
import { rooms } from './routes/rooms'
import { services } from './routes/services'
import type { AppEnv } from './types'

const app = new Hono<AppEnv>()

app.use('/api/*', secureHeaders())
app.use('/api/*', withDatabase)
app.use('/api/*', requireAuth)

app.get('/api/health', async (c) => {
  await c.get('sql')`select 1`
  return c.json({ status: 'healthy', timestamp: new Date().toISOString() })
})

// Đường dẫn giữ nguyên so với Kong cũ nên frontend không phải đổi URL.
app.route('/api/auth', auth)
app.route('/api/auth', hotels)
app.route('/api/rooms', rooms)
app.route('/api/guests', guests)
app.route('/api/services', services)
app.route('/api/bookings', bookings)
app.route('/api/payments', payments)
app.route('/api/histories', history)

app.notFound((c) => c.json({ success: false, message: `Route ${c.req.path} not found` }, 404))

app.onError((err, c) => {
  if (err instanceof ApiError) return c.json({ success: false, message: err.message }, err.status)
  if (isInvalidInput(err)) return c.json({ success: false, message: 'Invalid input' }, 400)
  console.error('Unhandled error:', err)
  return c.json({ success: false, message: 'Internal Server Error' }, 500)
})

export default app
