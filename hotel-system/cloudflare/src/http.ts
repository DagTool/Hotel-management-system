import type { Context } from 'hono'
import { z } from 'zod'
import type { AppEnv } from './types'

export type Ctx = Context<AppEnv>

export type ErrorStatus = 400 | 401 | 403 | 404 | 409

export class ApiError extends Error {
  constructor(
    public readonly status: ErrorStatus,
    message: string,
  ) {
    super(message)
  }
}

const PG_UNIQUE_VIOLATION = '23505'
const PG_INVALID_TEXT_REPRESENTATION = '22P02'

const pgCode = (err: unknown): string | undefined =>
  typeof err === 'object' && err !== null ? (err as { code?: string }).code : undefined

export const isUniqueViolation = (err: unknown): boolean => pgCode(err) === PG_UNIQUE_VIOLATION

export const isInvalidInput = (err: unknown): boolean => pgCode(err) === PG_INVALID_TEXT_REPRESENTATION

export const uuid = z.string().uuid('Invalid id')
export const recordNote = z.string().max(1000).refine((value) => !value.includes('\0')).transform((value) => value.trim())

function validate<T extends z.ZodTypeAny>(schema: T, raw: unknown): z.infer<T> {
  const result = schema.safeParse(raw)
  if (!result.success) {
    const issue = result.error.issues[0]
    const field = issue.path.join('.')
    throw new ApiError(400, field ? `${field}: ${issue.message}` : issue.message)
  }
  return result.data
}

export async function parseBody<T extends z.ZodTypeAny>(c: Ctx, schema: T): Promise<z.infer<T>> {
  let raw: unknown
  try {
    raw = await c.req.json()
  } catch {
    raw = {}
  }
  return validate(schema, raw)
}

export function parseQuery<T extends z.ZodTypeAny>(c: Ctx, schema: T): z.infer<T> {
  return validate(schema, c.req.query())
}

export function parseParam(c: Ctx, name: string): string {
  return validate(uuid, c.req.param(name))
}

/** Branch của người đang đăng nhập. Mọi dữ liệu đều bị giới hạn trong branch này. */
export function currentBranch(c: Ctx): string {
  const branchId = c.get('user').branch_id
  if (!branchId) throw new ApiError(400, 'User chưa chọn chi nhánh')
  return branchId
}

/** Query/body có `branch_id` thì phải trùng branch trong token, nếu không thì từ chối. */
export function assertOwnBranch(c: Ctx, requested: string): string {
  const own = currentBranch(c)
  if (requested !== own) throw new ApiError(403, 'Bạn không có quyền truy cập chi nhánh này')
  return own
}

export function requireAdmin(c: Ctx, message: string): void {
  if (c.get('user').role !== 'admin') throw new ApiError(403, message)
}
