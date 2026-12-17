import { Hono } from 'hono'
import { z } from 'zod'
import { ApiError, assertOwnBranch, currentBranch, isUniqueViolation, parseBody, parseParam, parseQuery, requireAdmin, uuid } from '../http'
import type { AppEnv, Tx } from '../types'

export const paymentMethod = z.enum(['cash', 'transfer', 'card'])

const listQuery = z.object({ branch_id: uuid, booking_id: uuid.optional() })

const reportQuery = z.object({
  branch_id: uuid,
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
})

const createBody = z.object({
  branch_id: uuid,
  booking_id: uuid,
  amount: z.coerce.number().positive().optional(),
  method: paymentMethod,
  note: z.string().max(500).optional(),
})

const ALREADY_PAID = 'Booking đã được thanh toán thành công trước đó'
const NOT_PENDING = 'Payment not found or not in pending status'

export const payments = new Hono<AppEnv>()

// Callers lock the booking before creating or reusing a payment.
export async function recordPayment(tx: Tx, bookingId: string, branchId: string, amount: number, method: string, note?: string) {
  const [existing] = await tx`
    select * from payment_svc.payments
    where booking_id = ${bookingId} and branch_id = ${branchId} and status in ('pending', 'success')
    order by (status = 'success') desc, created_at, id limit 1`
  if (existing?.status === 'success') throw new ApiError(409, ALREADY_PAID)
  if (existing) {
    if (Number(existing.amount) === amount) return existing
    const [updated] = await tx`
      update payment_svc.payments set amount = ${amount}
      where id = ${existing.id} and status = 'pending' returning *`
    if (!updated) throw new ApiError(409, 'Giao dịch đã được xử lý')
    return updated
  }

  const [created] = await tx`
    insert into payment_svc.payments (branch_id, booking_id, amount, method, status, note)
    values (${branchId}, ${bookingId}, ${amount}, ${method}, 'pending', ${note ?? null})
    returning *`
  return created
}

// '/report' khai báo trước '/:id' để không bị nuốt route.
payments.get('/report', async (c) => {
  const { branch_id, from, to } = parseQuery(c, reportQuery)
  const branchId = assertOwnBranch(c, branch_id)
  const sql = c.get('sql')

  const fromFilter = from ? sql`and created_at >= ${from}` : sql``
  const toFilter = to ? sql`and created_at <= ${to}` : sql``

  const breakdown = await sql`
    select
      count(*) filter (where status = 'success') as total_transactions,
      coalesce(sum(amount) filter (where status = 'success'), 0) as total_revenue,
      coalesce(sum(amount) filter (where status = 'pending'), 0) as pending_amount,
      method,
      date_trunc('day', created_at) as date
    from payment_svc.payments
    where branch_id = ${branchId} ${fromFilter} ${toFilter}
    group by method, date_trunc('day', created_at)
    order by date desc`

  const [summary] = await sql`
    select
      count(*) filter (where status = 'success') as total_transactions,
      coalesce(sum(amount) filter (where status = 'success'), 0) as total_revenue,
      coalesce(sum(amount) filter (where status = 'pending'), 0) as pending_amount
    from payment_svc.payments where branch_id = ${branchId} ${fromFilter} ${toFilter}`

  return c.json({ success: true, summary, breakdown })
})

payments.get('/', async (c) => {
  const { branch_id, booking_id } = parseQuery(c, listQuery)
  const branchId = assertOwnBranch(c, branch_id)
  const sql = c.get('sql')
  const bookingFilter = booking_id ? sql`and booking_id = ${booking_id}` : sql``
  const data = await sql`
    select * from payment_svc.payments where branch_id = ${branchId} ${bookingFilter} order by created_at desc`
  return c.json({ success: true, data })
})

payments.get('/:id', async (c) => {
  const id = parseParam(c, 'id')
  const [payment] = await c.get('sql')`
    select * from payment_svc.payments where id = ${id} and branch_id = ${currentBranch(c)}`
  if (!payment) throw new ApiError(404, 'Payment not found')
  return c.json({ success: true, data: payment })
})

// The completed booking is the source of truth for the payment total.
payments.post('/', async (c) => {
  const body = await parseBody(c, createBody)
  const branchId = assertOwnBranch(c, body.branch_id)

  const payment = await c.get('sql').begin(async (tx) => {
    // Khóa booking để hai lần thanh toán đồng thời không cùng lọt qua bước kiểm tra.
    const [booking] = await tx`
      select id, total_amount, status from booking_svc.bookings
      where id = ${body.booking_id} and branch_id = ${branchId} for update`
    if (!booking) throw new ApiError(404, 'Booking not found')

    const amount = Number(booking.total_amount)
    if (booking.status !== 'completed' || !(amount > 0)) throw new ApiError(409, 'Booking chưa có hóa đơn cần thanh toán')
    if (body.amount !== undefined && body.amount !== amount) throw new ApiError(400, 'Số tiền không khớp với hóa đơn')
    return recordPayment(tx, booking.id, branchId, amount, body.method, body.note)
  })

  return c.json({ success: true, data: payment }, 201)
})

payments.patch('/:id/confirm', async (c) => {
  requireAdmin(c, 'Chỉ quản trị viên mới có quyền xác nhận thanh toán')
  const id = parseParam(c, 'id')
  try {
    const [payment] = await c.get('sql')`
      update payment_svc.payments set status = 'success'
      where id = ${id} and branch_id = ${currentBranch(c)} and status = 'pending'
        and exists (select 1 from booking_svc.bookings where id = payment_svc.payments.booking_id and status = 'completed')
      returning *`
    if (!payment) throw new ApiError(404, NOT_PENDING)
    return c.json({ success: true, data: payment })
  } catch (err) {
    // Unique index uq_payments_one_success_per_booking: booking đã có khoản thanh toán thành công khác.
    if (isUniqueViolation(err)) throw new ApiError(409, ALREADY_PAID)
    throw err
  }
})

payments.patch('/:id/fail', async (c) => {
  requireAdmin(c, 'Chỉ quản trị viên mới có quyền từ chối thanh toán')
  const id = parseParam(c, 'id')
  const [payment] = await c.get('sql')`
    update payment_svc.payments set status = 'failed'
    where id = ${id} and branch_id = ${currentBranch(c)} and status = 'pending'
    returning *`
  if (!payment) throw new ApiError(404, NOT_PENDING)
  return c.json({ success: true, data: payment })
})
