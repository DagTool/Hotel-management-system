import { Hono } from 'hono'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '../src/http'
import { bookings } from '../src/routes/bookings'
import { payments } from '../src/routes/payments'
import { rooms } from '../src/routes/rooms'
import type { AppEnv, Role, Sql } from '../src/types'

const branchId = '11111111-1111-4111-8111-111111111111'
const roomId = '22222222-2222-4222-8222-222222222222'
const guestId = '33333333-3333-4333-8333-333333333333'
const bookingId = '44444444-4444-4444-8444-444444444444'
const paymentId = '55555555-5555-4555-8555-555555555555'

function makeApp(role: Role, sql?: unknown) {
  const app = new Hono<AppEnv>()
  app.use('*', async (c, next) => {
    c.set('user', { id: guestId, branch_id: branchId, hotel_id: null, username: 'test', role })
    if (sql) c.set('sql', sql as Sql)
    await next()
  })
  app.onError((err, c) => err instanceof ApiError
    ? c.json({ message: err.message }, err.status)
    : c.json({ message: 'Unexpected error' }, 500))
  app.route('/bookings', bookings)
  app.route('/payments', payments)
  app.route('/rooms', rooms)
  return app
}

const jsonRequest = (method: string, body: Record<string, unknown>) => ({
  method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
})

describe('booking and payment guards', () => {
  it.each(['confirm', 'fail'])('denies staff payment %s before any database operation', async (action) => {
    const sql = vi.fn()
    const app = makeApp('staff', sql)
    const response = await app.request(`/payments/${paymentId}/${action}`, { method: 'PATCH' })
    expect(response.status).toBe(403)
    expect(sql).not.toHaveBeenCalled()
  })

  it('refuses a restricted guest without changing the room', async () => {
    const transaction = vi.fn()
      .mockResolvedValueOnce([{ id: roomId, status: 'available' }])
      .mockResolvedValueOnce([{ is_blacklisted: true }])
    const app = makeApp('admin', { begin: (work: (tx: typeof transaction) => unknown) => work(transaction) })
    const response = await app.request('/bookings/check-in', jsonRequest('POST', {
      branch_id: branchId, room_id: roomId, guest_id: guestId, booking_type: 'hourly',
    }))
    expect(response.status).toBe(409)
    expect(transaction).toHaveBeenCalledTimes(2)
  })

  it('returns the saved receipt on a repeated checkout', async () => {
    const receipt = { total_amount: 120000, room_price: 100000, service_price: 20000, stay_duration_hours: 1 }
    const transaction = vi.fn().mockResolvedValueOnce([{
      id: bookingId, status: 'completed', checkout_receipt: receipt, checkout_payment_id: paymentId,
    }])
    const app = makeApp('staff', { begin: (work: (tx: typeof transaction) => unknown) => work(transaction) })
    const response = await app.request(`/bookings/${bookingId}/check-out`, jsonRequest('POST', { payment_method: 'cash' }))
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ receipt, payment_id: paymentId })
    expect(transaction).toHaveBeenCalledTimes(1)
  })

  it('does not change room or booking when reserving payment fails', async () => {
    const transaction = vi.fn()
      .mockResolvedValueOnce([{ id: bookingId, room_id: roomId, status: 'active', booking_type: 'hourly', check_in: new Date(Date.now() - 60000) }])
      .mockResolvedValueOnce([{ id: roomId, hourly_base_price: 100000, hourly_extra_price: 30000 }])
      .mockResolvedValueOnce([{ service_total: '20000' }])
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error('Payment unavailable'))
    const app = makeApp('staff', { begin: (work: (tx: typeof transaction) => unknown) => work(transaction) })
    const response = await app.request(`/bookings/${bookingId}/check-out`, jsonRequest('POST', { payment_method: 'cash' }))
    expect(response.status).toBe(500)
    expect(transaction.mock.calls[4]).toContain(120000)
    expect(transaction).toHaveBeenCalledTimes(5)
  })

  it('refuses a direct move to occupied even before querying PostgreSQL', async () => {
    const sql = vi.fn()
    const app = makeApp('admin', sql)
    const response = await app.request(`/rooms/${roomId}/status`, jsonRequest('PATCH', { status: 'occupied' }))
    expect(response.status).toBe(409)
    expect(sql).not.toHaveBeenCalled()
  })
})
