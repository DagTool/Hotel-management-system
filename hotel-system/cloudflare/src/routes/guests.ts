import { Hono } from 'hono'
import { z } from 'zod'
import { ApiError, assertOwnBranch, currentBranch, parseBody, parseParam, parseQuery, recordNote, uuid } from '../http'
import type { AppEnv } from '../types'

const listQuery = z.object({ branch_id: uuid, search: z.string().trim().max(100).optional() })

const createBody = z.object({
  branch_id: uuid,
  full_name: z.string().trim().min(1).max(100),
  phone: z.string().max(20).optional(),
  id_number: z.string().max(20).optional(),
})

const updateBody = z.object({
  full_name: z.string().trim().min(1).max(100).optional(),
  phone: z.string().max(20).optional(),
  id_number: z.string().max(20).optional(),
  loyalty_points: z.coerce.number().int().min(0).optional(),
  note: recordNote.optional(),
})

const blacklistBody = z.object({ is_blacklisted: z.boolean() })

/** Escape ký tự đặc biệt của LIKE để người dùng gõ % hoặc _ không thành wildcard. */
const likePattern = (term: string): string => `%${term.replace(/[\\%_]/g, '\\$&')}%`

export const guests = new Hono<AppEnv>()

guests.get('/', async (c) => {
  const { branch_id, search } = parseQuery(c, listQuery)
  const branchId = assertOwnBranch(c, branch_id)
  const sql = c.get('sql')
  const filter = search
    ? sql`and (full_name ilike ${likePattern(search)} or phone ilike ${likePattern(search)} or id_number ilike ${likePattern(search)})`
    : sql``
  const data = await sql`
    select * from guest_svc.guests where branch_id = ${branchId} ${filter} order by created_at desc`
  return c.json({ success: true, data })
})

guests.post('/', async (c) => {
  const body = await parseBody(c, createBody)
  const branchId = assertOwnBranch(c, body.branch_id)
  const [guest] = await c.get('sql')`
    insert into guest_svc.guests (branch_id, full_name, phone, id_number)
    values (${branchId}, ${body.full_name}, ${body.phone ?? null}, ${body.id_number ?? null})
    returning *`
  return c.json({ success: true, data: guest }, 201)
})

guests.put('/:id', async (c) => {
  const id = parseParam(c, 'id')
  const body = await parseBody(c, updateBody)
  const [guest] = await c.get('sql')`
    update guest_svc.guests set
      full_name = coalesce(${body.full_name ?? null}, full_name),
      phone = coalesce(${body.phone ?? null}, phone),
      id_number = coalesce(${body.id_number ?? null}, id_number),
      loyalty_points = coalesce(${body.loyalty_points ?? null}, loyalty_points),
      note = coalesce(${body.note ?? null}, note)
    where id = ${id} and branch_id = ${currentBranch(c)}
    returning *`
  if (!guest) throw new ApiError(404, 'Guest not found')
  return c.json({ success: true, data: guest })
})

guests.patch('/:id/blacklist', async (c) => {
  const id = parseParam(c, 'id')
  const { is_blacklisted } = await parseBody(c, blacklistBody)
  const [guest] = await c.get('sql')`
    update guest_svc.guests set is_blacklisted = ${is_blacklisted}
    where id = ${id} and branch_id = ${currentBranch(c)}
    returning *`
  if (!guest) throw new ApiError(404, 'Guest not found')
  return c.json({ success: true, data: guest })
})
