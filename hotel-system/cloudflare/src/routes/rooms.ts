import { Hono } from 'hono'
import { z } from 'zod'
import { ApiError, assertOwnBranch, currentBranch, isUniqueViolation, parseBody, parseParam, parseQuery, recordNote, uuid } from '../http'
import { planRooms } from '../lib/room-generator'
import type { AppEnv } from '../types'

const MAX_GENERATED_ROOMS = 500
const ROOM_STATUSES = ['available', 'occupied', 'cleaning', 'maintenance'] as const

const price = z.coerce.number().min(0)

const branchQuery = z.object({ branch_id: uuid })

const createRoomBody = z.object({
  branch_id: uuid,
  room_number: z.string().trim().min(1).max(50),
  floor: z.coerce.number().int(),
  type: z.string().max(50).optional(),
  base_price: price.optional(),
  hourly_base_price: price.optional(),
  hourly_extra_price: price.optional(),
})

const updateRoomBody = z.object({
  room_number: z.string().trim().min(1).max(50).optional(),
  floor: z.coerce.number().int().optional(),
  type: z.string().max(50).optional(),
  base_price: price.optional(),
  hourly_base_price: price.optional(),
  hourly_extra_price: price.optional(),
  note: recordNote.optional(),
})

const statusBody = z.object({ status: z.enum(ROOM_STATUSES, { message: 'Invalid status' }) })

const aiBody = z.object({ branch_id: uuid, command: z.string().trim().min(1).max(500) })

const DUPLICATE_ROOM = 'Room number already exists in this branch'

export const rooms = new Hono<AppEnv>()

rooms.get('/', async (c) => {
  const { branch_id } = parseQuery(c, branchQuery)
  const branchId = assertOwnBranch(c, branch_id)
  const data = await c.get('sql')`
    select * from room_svc.rooms where branch_id = ${branchId} order by floor, room_number`
  return c.json({ success: true, data })
})

rooms.post('/', async (c) => {
  const body = await parseBody(c, createRoomBody)
  const branchId = assertOwnBranch(c, body.branch_id)
  try {
    const [room] = await c.get('sql')`
      insert into room_svc.rooms (branch_id, room_number, floor, type, base_price, hourly_base_price, hourly_extra_price)
      values (${branchId}, ${body.room_number}, ${body.floor}, ${body.type ?? null},
              ${body.base_price ?? 0}, ${body.hourly_base_price ?? 0}, ${body.hourly_extra_price ?? 0})
      returning *`
    return c.json({ success: true, data: room }, 201)
  } catch (err) {
    if (isUniqueViolation(err)) throw new ApiError(400, DUPLICATE_ROOM)
    throw err
  }
})

// Khai báo trước '/:id' để không bị nuốt route.
rooms.post('/ai-generate', async (c) => {
  const body = await parseBody(c, aiBody)
  const branchId = assertOwnBranch(c, body.branch_id)

  const plan = planRooms(body.command)
  if (plan.rooms.length === 0) throw new ApiError(400, 'Could not parse any rooms to generate.')
  if (plan.rooms.length > MAX_GENERATED_ROOMS) {
    throw new ApiError(400, `Chỉ được tạo tối đa ${MAX_GENERATED_ROOMS} phòng mỗi lần`)
  }

  const sql = c.get('sql')
  const toInsert = plan.rooms.map((room) => ({ ...room, branch_id: branchId }))
  const created = await sql`
    insert into room_svc.rooms ${sql(toInsert, 'branch_id', 'room_number', 'floor', 'type', 'base_price', 'hourly_base_price', 'hourly_extra_price')}
    on conflict (branch_id, room_number) do nothing
    returning *`

  return c.json(
    {
      success: true,
      message: 'AI bulk generation completed successfully!',
      stats: {
        parsedCommand: body.command,
        totalFloors: plan.totalFloors,
        roomsRequested: plan.rooms.length,
        roomsCreated: created.length,
        roomsSkipped: plan.rooms.length - created.length,
      },
      data: created,
    },
    201,
  )
})

rooms.put('/:id', async (c) => {
  const id = parseParam(c, 'id')
  const body = await parseBody(c, updateRoomBody)
  const branchId = currentBranch(c)
  try {
    const [room] = await c.get('sql')`
      update room_svc.rooms set
        room_number = coalesce(${body.room_number ?? null}, room_number),
        floor = coalesce(${body.floor ?? null}, floor),
        type = coalesce(${body.type ?? null}, type),
        base_price = coalesce(${body.base_price ?? null}, base_price),
        hourly_base_price = coalesce(${body.hourly_base_price ?? null}, hourly_base_price),
        hourly_extra_price = coalesce(${body.hourly_extra_price ?? null}, hourly_extra_price),
        note = coalesce(${body.note ?? null}, note)
      where id = ${id} and branch_id = ${branchId}
      returning *`
    if (!room) throw new ApiError(404, 'Room not found')
    return c.json({ success: true, data: room })
  } catch (err) {
    if (isUniqueViolation(err)) throw new ApiError(400, DUPLICATE_ROOM)
    throw err
  }
})

rooms.patch('/:id/status', async (c) => {
  const id = parseParam(c, 'id')
  const { status } = await parseBody(c, statusBody)
  if (status === 'occupied') throw new ApiError(409, 'Dùng chức năng nhận phòng để đổi trạng thái')
  const [room] = await c.get('sql')`
    update room_svc.rooms set status = ${status}
    where id = ${id} and branch_id = ${currentBranch(c)} and status <> 'occupied'
    returning *`
  if (!room) throw new ApiError(409, 'Phòng không tồn tại hoặc cần trả phòng trước')
  return c.json({ success: true, data: room })
})

rooms.delete('/:id', async (c) => {
  const id = parseParam(c, 'id')
  const deleted = await c.get('sql')`
    delete from room_svc.rooms where id = ${id} and branch_id = ${currentBranch(c)} returning id`
  if (deleted.length === 0) throw new ApiError(404, 'Room not found')
  return c.json({ success: true, message: 'Room deleted successfully' })
})
