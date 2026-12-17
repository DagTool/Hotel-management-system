import { Hono } from 'hono'
import { z } from 'zod'
import { ApiError, isUniqueViolation, parseBody } from '../http'
import { createHotelAndBranch, listAdminHotels } from '../lib/hotels'
import { hashPassword, sha256Hex, verifyPassword } from '../lib/password'
import { issueToken, REFRESH_TTL_SECONDS, verifyToken } from '../middleware'
import type { AppEnv, AuthUser, Env, Sql } from '../types'

const registerBody = z.object({
  username: z.string().trim().min(3).max(100),
  email: z.string().trim().toLowerCase().email().max(255),
  password: z.string().min(8).max(200),
  role: z.enum(['admin', 'staff'], { message: 'Invalid role' }),
  hotelName: z.string().trim().min(1).max(255).optional(),
  inviteCode: z.string().trim().max(50).optional(),
})

const loginBody = z.object({
  username: z.string().min(1, 'Username và password là bắt buộc'),
  password: z.string().min(1, 'Username và password là bắt buộc'),
})

const refreshBody = z.object({ refreshToken: z.string().min(1, 'Refresh token là bắt buộc') })

const logoutBody = z.object({ refreshToken: z.string().optional() })

interface UserRow {
  id: string
  username: string
  email: string
  role: 'admin' | 'staff'
  hotel_id: string | null
  branch_id: string | null
}

export const toAuthUser = (u: UserRow): AuthUser => ({
  id: u.id,
  username: u.username,
  role: u.role,
  hotel_id: u.hotel_id,
  branch_id: u.branch_id,
})

export const toPublicUser = (u: UserRow) => ({
  id: u.id,
  username: u.username,
  email: u.email,
  role: u.role,
  hotel_id: u.hotel_id,
  branch_id: u.branch_id,
})

/** Cấp access + refresh token và lưu bản băm của refresh token. */
export async function startSession(env: Env, sql: Sql, user: UserRow) {
  const authUser = toAuthUser(user)
  const accessToken = await issueToken(env, authUser, 'access')
  const refreshToken = await issueToken(env, authUser, 'refresh')
  const expiresAt = new Date(Date.now() + REFRESH_TTL_SECONDS * 1000)
  await sql`
    insert into auth_svc.refresh_tokens (user_id, token, expires_at)
    values (${user.id}, ${await sha256Hex(refreshToken)}, ${expiresAt})`
  return { accessToken, refreshToken }
}

export const auth = new Hono<AppEnv>()

auth.post('/register', async (c) => {
  const body = await parseBody(c, registerBody)
  const passwordHash = await hashPassword(body.password)

  try {
    await c.get('sql').begin(async (tx) => {
      const existing = await tx`
        select 1 from auth_svc.users where username = ${body.username} or email = ${body.email}`
      if (existing.length > 0) throw new ApiError(400, 'Username or email already exists')

      const userId = crypto.randomUUID()

      if (body.role === 'admin') {
        if (!body.hotelName) throw new ApiError(400, 'Hotel name is required for admin')
        const { hotelId, branchId } = await createHotelAndBranch(tx, body.hotelName)
        await tx`
          insert into auth_svc.users (id, hotel_id, branch_id, username, email, password, role)
          values (${userId}, ${hotelId}, ${branchId}, ${body.username}, ${body.email}, ${passwordHash}, 'admin')`
        await tx`insert into auth_svc.admin_hotels (admin_id, hotel_id) values (${userId}, ${hotelId})`
        return
      }

      if (!body.inviteCode) throw new ApiError(400, 'Invite code is required for staff')
      const [branch] = await tx`
        select id, hotel_id, invite_code_expires_at from auth_svc.branches where invite_code = ${body.inviteCode}`
      if (!branch) throw new ApiError(400, 'Invalid invite code')
      if (branch.invite_code_expires_at && new Date() > new Date(branch.invite_code_expires_at)) {
        throw new ApiError(400, 'Invite code has expired')
      }
      await tx`
        insert into auth_svc.users (id, hotel_id, branch_id, username, email, password, role)
        values (${userId}, ${branch.hotel_id}, ${branch.id}, ${body.username}, ${body.email}, ${passwordHash}, 'staff')`
    })
  } catch (err) {
    // Hai request đăng ký cùng lúc cùng lọt qua bước kiểm tra tồn tại: unique constraint chặn bản thứ hai.
    if (isUniqueViolation(err)) throw new ApiError(400, 'Username or email already exists')
    throw err
  }

  return c.json({ success: true, message: 'User registered successfully' }, 201)
})

auth.post('/login', async (c) => {
  const { username, password } = await parseBody(c, loginBody)
  const sql = c.get('sql')

  const [user] = await sql<(UserRow & { password: string })[]>`
    select id, username, email, role, hotel_id, branch_id, password
    from auth_svc.users where username = ${username}`
  // Username không tồn tại vẫn tốn thời gian băm như thật, để không dò được tên tài khoản qua độ trễ.
  const valid = user ? await verifyPassword(password, user.password) : (await hashPassword(password), false)
  if (!user || !valid) throw new ApiError(401, 'Sai username hoặc password')

  await sql`delete from auth_svc.refresh_tokens where expires_at < now()`
  const tokens = await startSession(c.env, sql, user)
  const hotels = user.role === 'admin' ? await listAdminHotels(sql, user.id) : []

  return c.json({
    success: true,
    message: 'Đăng nhập thành công',
    data: { ...tokens, user: toPublicUser(user), hotels },
  })
})

auth.post('/refresh', async (c) => {
  const { refreshToken } = await parseBody(c, refreshBody)
  const sql = c.get('sql')
  const invalid = new ApiError(401, 'Refresh token không hợp lệ hoặc đã hết hạn')

  const claims = await verifyToken(c.env, refreshToken, 'refresh').catch(() => {
    throw invalid
  })
  const stored = await sql`
    select 1 from auth_svc.refresh_tokens
    where token = ${await sha256Hex(refreshToken)} and expires_at > now()`
  if (stored.length === 0) throw invalid

  // Lấy lại thông tin từ DB để role/chi nhánh luôn mới nhất.
  const [user] = await sql<UserRow[]>`
    select id, username, email, role, hotel_id, branch_id from auth_svc.users where id = ${claims.id}`
  if (!user) throw invalid

  const accessToken = await issueToken(c.env, toAuthUser(user), 'access')
  return c.json({ success: true, data: { accessToken } })
})

auth.post('/logout', async (c) => {
  const { refreshToken } = await parseBody(c, logoutBody)
  if (refreshToken) {
    await c.get('sql')`delete from auth_svc.refresh_tokens where token = ${await sha256Hex(refreshToken)}`
  }
  return c.json({ success: true, message: 'Đăng xuất thành công' })
})

auth.get('/me', async (c) => {
  const sql = c.get('sql')
  const [user] = await sql<UserRow[]>`
    select id, username, email, role, hotel_id, branch_id, created_at
    from auth_svc.users where id = ${c.get('user').id}`
  if (!user) throw new ApiError(404, 'Không tìm thấy user')
  const hotels = user.role === 'admin' ? await listAdminHotels(sql, user.id) : []
  return c.json({ success: true, data: { user, hotels } })
})
