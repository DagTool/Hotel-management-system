import { Hono } from 'hono'
import { z } from 'zod'
import { ApiError, assertOwnBranch, currentBranch, parseBody, parseParam, parseQuery, uuid } from '../http'
import { calculateRoomCharge, type BookingType } from '../lib/pricing'
import { paymentMethod, recordPayment } from './payments'
import type { AppEnv, AuthUser, Tx } from '../types'

const BOOKING_TYPES = ['hourly', 'daily', 'overnight'] as const

const listQuery = z.object({
  branch_id: uuid,
  status: z.enum(['active', 'completed', 'cancelled']).optional(),
})

const checkInBody = z.object({
  branch_id: uuid,
  room_id: uuid,
  guest_id: uuid,
  booking_type: z.enum(BOOKING_TYPES),
})

const checkOutBody = z.object({ payment_method: paymentMethod })

interface HistoryEntry {
  branchId: string
  roomId: string
  roomNumber: string
  bookingId: string
  action: 'check_in' | 'check_out'
  user: AuthUser
}

/** Ghi log trong cùng transaction với booking: không còn trường hợp booking có mà log mất. */
async function writeHistory(tx: Tx, entry: HistoryEntry): Promise<void> {
  await tx`
    insert into history_svc.history_logs
      (branch_id, room_id, room_number, booking_id, action, performed_by, performed_by_username)
    values (${entry.branchId}, ${entry.roomId}, ${entry.roomNumber}, ${entry.bookingId},
            ${entry.action}, ${entry.user.id}, ${entry.user.username})`
}

export const bookings = new Hono<AppEnv>()

bookings.get('/', async (c) => {
  const { branch_id, status } = parseQuery(c, listQuery)
  const branchId = assertOwnBranch(c, branch_id)
  const sql = c.get('sql')
  const statusFilter = status ? sql`and status = ${status}` : sql``
  const data = await sql`
    select * from booking_svc.bookings where branch_id = ${branchId} ${statusFilter} order by created_at desc`
  return c.json({ success: true, data })
})

bookings.post('/check-in', async (c) => {
  const body = await parseBody(c, checkInBody)
  const branchId = assertOwnBranch(c, body.branch_id)
  const user = c.get('user')

  const booking = await c.get('sql').begin(async (tx) => {
    // Khóa dòng phòng: các check-in đồng thời vào cùng một phòng được xử lý tuần tự.
    const [room] = await tx`
      select id, room_number, status from room_svc.rooms
      where id = ${body.room_id} and branch_id = ${branchId} for update`
    if (!room) throw new ApiError(404, 'Room not found')
    if (room.status !== 'available') throw new ApiError(409, 'Chỉ có thể nhận phòng đang trống')

    const [guest] = await tx`
      select is_blacklisted from guest_svc.guests where id = ${body.guest_id} and branch_id = ${branchId} for share`
    if (!guest) throw new ApiError(404, 'Guest not found')
    if (guest.is_blacklisted) throw new ApiError(409, 'Khách nằm trong danh sách hạn chế nhận phòng')

    const active = await tx`
      select 1 from booking_svc.bookings where room_id = ${room.id} and status = 'active'`
    if (active.length > 0) throw new ApiError(409, 'Phòng này đang được sử dụng (Double Booking)')

    await tx`update room_svc.rooms set status = 'occupied' where id = ${room.id}`

    const [created] = await tx`
      insert into booking_svc.bookings (branch_id, room_id, guest_id, created_by, booking_type, check_in, status)
      values (${branchId}, ${room.id}, ${body.guest_id}, ${user.id}, ${body.booking_type}, now(), 'active')
      returning *`

    await writeHistory(tx, {
      branchId,
      roomId: room.id,
      roomNumber: room.room_number,
      bookingId: created.id,
      action: 'check_in',
      user,
    })
    return created
  })

  return c.json({ success: true, data: booking }, 201)
})

bookings.post('/:id/check-out', async (c) => {
  const id = parseParam(c, 'id')
  const branchId = currentBranch(c)
  const user = c.get('user')
  const { payment_method } = await parseBody(c, checkOutBody)

  const result = await c.get('sql').begin(async (tx) => {
    const [booking] = await tx`
      select * from booking_svc.bookings
      where id = ${id} and branch_id = ${branchId} for update`
    if (!booking) throw new ApiError(404, 'Booking not found')
    if (booking.status === 'completed' && booking.checkout_receipt) {
      return { booking, receipt: booking.checkout_receipt, payment: booking.checkout_payment_id }
    }
    if (booking.status !== 'active') throw new ApiError(409, 'Booking đã kết thúc')

    const [room] = await tx`select * from room_svc.rooms where id = ${booking.room_id}`
    if (!room) throw new ApiError(404, 'Room details not found')

    const checkOutTime = new Date()
    const charge = calculateRoomCharge(booking.booking_type as BookingType, new Date(booking.check_in), checkOutTime, {
      base_price: room.base_price,
      hourly_base_price: room.hourly_base_price,
      hourly_extra_price: room.hourly_extra_price,
    })

    const [{ service_total }] = await tx`
      select coalesce(sum(total_price), 0) as service_total
      from inventory_svc.booking_services
      where booking_id = ${booking.id} and status <> 'cancelled'`
    const servicePrice = Number(service_total)
    const totalAmount = Math.round((charge.roomPrice + servicePrice) * 100) / 100
    const receipt = {
      stay_duration_hours: charge.stayHours,
      room_price: charge.roomPrice,
      service_price: servicePrice,
      total_amount: totalAmount,
    }
    const payment = totalAmount > 0 ? await recordPayment(tx, booking.id, branchId, totalAmount, payment_method) : null

    const [updated] = await tx`
      update booking_svc.bookings
      set check_out = ${checkOutTime}, status = 'completed', total_amount = ${totalAmount},
          checkout_receipt = ${tx.json(receipt)}, checkout_payment_id = ${payment?.id ?? null}
      where id = ${booking.id}
      returning *`

    await tx`update room_svc.rooms set status = 'cleaning' where id = ${room.id}`

    await writeHistory(tx, {
      branchId,
      roomId: room.id,
      roomNumber: room.room_number,
      bookingId: booking.id,
      action: 'check_out',
      user,
    })

    return {
      booking: updated,
      receipt,
      payment: payment?.id ?? null,
    }
  })

  return c.json({ success: true, data: result.booking, receipt: result.receipt, payment_id: result.payment })
})
