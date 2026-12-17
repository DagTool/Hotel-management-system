import type { MiddlewareHandler } from 'hono'
import { sign, verify } from 'hono/jwt'
import postgres from 'postgres'
import { ApiError } from './http'
import type { AppEnv, AuthUser, Env } from './types'

const ACCESS_TTL_SECONDS = 15 * 60
export const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60

type TokenType = 'access' | 'refresh'

/** Tạo client Postgres cho mỗi request và đóng sau khi trả lời. */
export const withDatabase: MiddlewareHandler<AppEnv> = async (c, next) => {
  const hyperdrive = c.env.HYPERDRIVE
  const databaseUrl = hyperdrive?.connectionString ?? c.env.DATABASE_URL
  const sslDisabled = hyperdrive || databaseUrl.includes('sslmode=disable')
  const sql = postgres(databaseUrl, {
    // Hyperdrive quản lý TLS tới Supabase. Khi kết nối trực tiếp, mặc định yêu cầu SSL.
    ssl: sslDisabled ? false : 'require',
    max: 1,
    prepare: Boolean(hyperdrive), // Supavisor transaction mode không hỗ trợ prepared statements.
    fetch_types: false,
    idle_timeout: 5,
    connect_timeout: 10,
  })
  c.set('sql', sql)
  try {
    await next()
  } finally {
    c.executionCtx.waitUntil(sql.end({ timeout: 5 }))
  }
}

export async function issueToken(env: Env, user: AuthUser, type: TokenType): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  const ttl = type === 'access' ? ACCESS_TTL_SECONDS : REFRESH_TTL_SECONDS
  return sign({ ...user, typ: type, iat: now, exp: now + ttl }, env.JWT_SECRET, 'HS256')
}

export async function verifyToken(env: Env, token: string, type: TokenType): Promise<AuthUser> {
  let payload: Record<string, unknown>
  try {
    payload = await verify(token, env.JWT_SECRET, 'HS256')
  } catch {
    throw new ApiError(401, 'Token không hợp lệ hoặc đã hết hạn')
  }
  if (payload.typ !== type) throw new ApiError(401, 'Token không hợp lệ hoặc đã hết hạn')
  return {
    id: String(payload.id),
    username: String(payload.username),
    role: payload.role === 'admin' ? 'admin' : 'staff',
    hotel_id: (payload.hotel_id as string | null) ?? null,
    branch_id: (payload.branch_id as string | null) ?? null,
  }
}

const PUBLIC_ROUTES = new Set([
  'GET /api/health',
  'POST /api/auth/register',
  'POST /api/auth/login',
  'POST /api/auth/refresh',
  'POST /api/auth/logout',
])

export const requireAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (PUBLIC_ROUTES.has(`${c.req.method} ${c.req.path}`)) return next()

  const header = c.req.header('Authorization')
  if (!header?.startsWith('Bearer ')) throw new ApiError(401, 'Không có token')
  c.set('user', await verifyToken(c.env, header.slice('Bearer '.length), 'access'))
  return next()
}
