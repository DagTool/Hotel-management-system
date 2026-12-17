import { Hono } from 'hono'
import { z } from 'zod'
import { ApiError, assertOwnBranch, currentBranch, parseBody, parseParam, parseQuery, uuid } from '../http'
import type { Ctx } from '../http'
import type { AppEnv } from '../types'

const branchQuery = z.object({ branch_id: uuid })

const createBody = z.object({
  branch_id: uuid,
  name: z.string().trim().min(1).max(100),
  description: z.string().max(500).optional(),
  price: z.coerce.number().min(0),
})

const updateBody = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  description: z.string().max(500).optional(),
  price: z.coerce.number().min(0).optional(),
  is_active: z.boolean().optional(),
})

const orderBody = z.object({
  service_id: uuid,
  quantity: z.coerce.number().int().min(1).max(1000),
})

export const services = new Hono<AppEnv>()

/** Booking phải thuộc chi nhánh đang đăng nhập thì mới được xem/sửa dịch vụ của nó. */
async function assertBookingInBranch(c: Ctx, bookingId: string): Promise<void> {
  const found = await c.get('sql')`
    select 1 from booking_svc.bookings where id = ${bookingId} and branch_id = ${currentBranch(c)}`
  if (found.length === 0) throw new ApiError(404, 'Booking not found')
}

services.get('/', async (c) => {
  const { branch_id } = parseQuery(c, branchQuery)
  const branchId = assertOwnBranch(c, branch_id)
  const data = await c.get('sql')`
    select * from inventory_svc.services
    where branch_id = ${branchId} and is_active = true order by name asc`
  return c.json({ success: true, data })
})

services.post('/', async (c) => {
  const body = await parseBody(c, createBody)
  const branchId = assertOwnBranch(c, body.branch_id)
  const [service] = await c.get('sql')`
    insert into inventory_svc.services (branch_id, name, description, price)
    values (${branchId}, ${body.name}, ${body.description ?? null}, ${body.price})
    returning *`
  return c.json({ success: true, data: service }, 201)
})

services.get('/booking/:booking_id', async (c) => {
  const bookingId = parseParam(c, 'booking_id')
  await assertBookingInBranch(c, bookingId)
  const data = await c.get('sql')`
    select bs.*, s.name, s.price
    from inventory_svc.booking_services bs
    join inventory_svc.services s on bs.service_id = s.id
    where bs.booking_id = ${bookingId}
    order by bs.created_at asc`
  return c.json({ success: true, data })
})

services.post('/booking/:booking_id', async (c) => {
  const bookingId = parseParam(c, 'booking_id')
  const { service_id, quantity } = await parseBody(c, orderBody)
  await assertBookingInBranch(c, bookingId)

  const [row] = await c.get('sql')`
    insert into inventory_svc.booking_services (booking_id, service_id, quantity, total_price)
    select ${bookingId}, s.id, ${quantity}, s.price * ${quantity}
    from inventory_svc.services s
    where s.id = ${service_id} and s.branch_id = ${currentBranch(c)} and s.is_active = true
    returning *`
  if (!row) throw new ApiError(404, 'Service not found')
  return c.json({ success: true, data: row }, 201)
})

services.delete('/booking/:booking_id/services/:id', async (c) => {
  const bookingId = parseParam(c, 'booking_id')
  const id = parseParam(c, 'id')
  await assertBookingInBranch(c, bookingId)
  const deleted = await c.get('sql')`
    delete from inventory_svc.booking_services where id = ${id} and booking_id = ${bookingId} returning id`
  if (deleted.length === 0) throw new ApiError(404, 'Booking service not found')
  return c.json({ success: true, message: 'Service removed from booking successfully' })
})

services.put('/:id', async (c) => {
  const id = parseParam(c, 'id')
  const body = await parseBody(c, updateBody)
  const [service] = await c.get('sql')`
    update inventory_svc.services set
      name = coalesce(${body.name ?? null}, name),
      description = coalesce(${body.description ?? null}, description),
      price = coalesce(${body.price ?? null}, price),
      is_active = coalesce(${body.is_active ?? null}, is_active)
    where id = ${id} and branch_id = ${currentBranch(c)}
    returning *`
  if (!service) throw new ApiError(404, 'Service not found')
  return c.json({ success: true, data: service })
})

// Xóa mềm để không làm mất lịch sử các đơn đã gọi.
services.delete('/:id', async (c) => {
  const id = parseParam(c, 'id')
  const updated = await c.get('sql')`
    update inventory_svc.services set is_active = false
    where id = ${id} and branch_id = ${currentBranch(c)} returning id`
  if (updated.length === 0) throw new ApiError(404, 'Service not found')
  return c.json({ success: true, message: 'Service deactivated successfully' })
})
