import { Hono } from 'hono'
import { z } from 'zod'
import { assertOwnBranch, parseQuery, uuid } from '../http'
import type { AppEnv } from '../types'

const MAX_LOGS = 1000

const listQuery = z.object({ branch_id: uuid })

export const history = new Hono<AppEnv>()

// Chỉ đọc: log check-in/check-out được ghi trong cùng transaction với booking (routes/bookings.ts),
// nên không còn endpoint POST để client tự ghi.
history.get('/', async (c) => {
  const { branch_id } = parseQuery(c, listQuery)
  const branchId = assertOwnBranch(c, branch_id)
  const data = await c.get('sql')`
    select * from history_svc.history_logs
    where branch_id = ${branchId}
    order by created_at desc
    limit ${MAX_LOGS}`
  return c.json({ success: true, data })
})
