import { Hono } from 'hono'
import { z } from 'zod'
import { ApiError, currentBranch, parseBody, parseParam, requireAdmin, uuid } from '../http'
import { createHotelAndBranch, inviteExpiry, listAdminHotels, newInviteCode } from '../lib/hotels'
import type { AppEnv } from '../types'
import { startSession, toPublicUser } from './auth'

const createHotelBody = z.object({ hotelName: z.string().trim().min(1, 'Tên hotel là bắt buộc').max(255) })
const switchHotelBody = z.object({ hotel_id: uuid })

interface SessionUser {
  id: string
  username: string
  email: string
  role: 'admin' | 'staff'
  hotel_id: string | null
  branch_id: string | null
}

export const hotels = new Hono<AppEnv>()

hotels.get('/hotels', async (c) => {
  requireAdmin(c, 'Chỉ Admin mới có quyền')
  const data = await listAdminHotels(c.get('sql'), c.get('user').id)
  return c.json({ success: true, data })
})

hotels.post('/hotels', async (c) => {
  requireAdmin(c, 'Chỉ Admin mới được tạo hotel')
  const { hotelName } = await parseBody(c, createHotelBody)
  const adminId = c.get('user').id

  const setup = await c.get('sql').begin(async (tx) => {
    const created = await createHotelAndBranch(tx, hotelName)
    await tx`insert into auth_svc.admin_hotels (admin_id, hotel_id) values (${adminId}, ${created.hotelId})`
    return created
  })

  return c.json(
    {
      success: true,
      message: 'Tạo hotel thành công',
      data: { id: setup.hotelId, name: hotelName, branch_id: setup.branchId, invite_code: setup.inviteCode },
    },
    201,
  )
})

hotels.post('/switch-hotel', async (c) => {
  requireAdmin(c, 'Chỉ Admin mới được chuyển hotel')
  const { hotel_id } = await parseBody(c, switchHotelBody)
  const sql = c.get('sql')
  const adminId = c.get('user').id

  const access = await sql`
    select 1 from auth_svc.admin_hotels where admin_id = ${adminId} and hotel_id = ${hotel_id}`
  if (access.length === 0) throw new ApiError(403, 'Bạn không có quyền quản lý hotel này')

  const [branch] = await sql`
    select id from auth_svc.branches where hotel_id = ${hotel_id} order by created_at asc limit 1`
  if (!branch) throw new ApiError(404, 'Hotel này chưa có chi nhánh nào')

  const [user] = await sql<SessionUser[]>`
    update auth_svc.users set hotel_id = ${hotel_id}, branch_id = ${branch.id}
    where id = ${adminId}
    returning id, username, email, role, hotel_id, branch_id`

  const tokens = await startSession(c.env, sql, user)
  return c.json({
    success: true,
    message: 'Đã chuyển hotel thành công',
    data: { ...tokens, user: toPublicUser(user) },
  })
})

// Xóa hotel kéo theo toàn bộ dữ liệu (chi nhánh, phòng, khách, booking, thanh toán, lịch sử) nhờ FK cascade.
hotels.delete('/hotels/:id', async (c) => {
  requireAdmin(c, 'Chỉ Admin mới được xóa hotel')
  const hotelId = parseParam(c, 'id')
  const adminId = c.get('user').id

  await c.get('sql').begin(async (tx) => {
    const access = await tx`
      select 1 from auth_svc.admin_hotels where admin_id = ${adminId} and hotel_id = ${hotelId}`
    if (access.length === 0) throw new ApiError(403, 'Bạn không có quyền quản lý hotel này')

    await tx`delete from auth_svc.users where hotel_id = ${hotelId} and role = 'staff'`
    await tx`delete from auth_svc.hotels where id = ${hotelId}`
  })

  return c.json({ success: true, message: 'Đã xóa khách sạn thành công' })
})

hotels.get('/branch', async (c) => {
  const user = c.get('user')
  const [branch] = await c.get('sql')`
    select id, name, invite_code, invite_code_expires_at from auth_svc.branches where id = ${currentBranch(c)}`
  if (!branch) throw new ApiError(404, 'Không tìm thấy chi nhánh')
  if (user.role !== 'admin') {
    delete branch.invite_code
    delete branch.invite_code_expires_at
  }
  return c.json({ success: true, data: branch })
})

hotels.post('/branch/refresh-invite', async (c) => {
  requireAdmin(c, 'Chỉ Admin mới có quyền tạo lại mã mời')
  const [branch] = await c.get('sql')`
    update auth_svc.branches
    set invite_code = ${newInviteCode()}, invite_code_expires_at = ${inviteExpiry()}
    where id = ${currentBranch(c)}
    returning id, name, invite_code, invite_code_expires_at`
  if (!branch) throw new ApiError(404, 'Không tìm thấy chi nhánh')
  return c.json({ success: true, message: 'Tạo mã mời mới thành công', data: branch })
})

hotels.get('/staff', async (c) => {
  const hotelId = c.get('user').hotel_id
  if (!hotelId) throw new ApiError(400, 'User chưa chọn khách sạn')
  const data = await c.get('sql')`
    select u.id, u.username, u.email, u.role, u.branch_id, b.name as branch_name, u.created_at
    from auth_svc.users u
    left join auth_svc.branches b on u.branch_id = b.id
    where u.hotel_id = ${hotelId}
    order by u.role desc, u.username asc`
  return c.json({ success: true, data })
})

hotels.delete('/staff/:id', async (c) => {
  requireAdmin(c, 'Chỉ Admin mới có quyền xóa nhân viên')
  const staffId = parseParam(c, 'id')
  const admin = c.get('user')
  if (staffId === admin.id) throw new ApiError(400, 'Bạn không thể tự xóa tài khoản của chính mình')

  const sql = c.get('sql')
  const [staff] = await sql`select id, role, hotel_id from auth_svc.users where id = ${staffId}`
  if (!staff) throw new ApiError(404, 'Không tìm thấy nhân viên')
  if (staff.hotel_id !== admin.hotel_id) throw new ApiError(403, 'Nhân viên này không thuộc khách sạn của bạn')
  if (staff.role === 'admin') throw new ApiError(403, 'Không thể xóa tài khoản Admin khác')

  await sql`delete from auth_svc.users where id = ${staffId}`
  return c.json({ success: true, message: 'Xóa nhân viên thành công' })
})
