import type postgres from 'postgres'

export type Sql = postgres.Sql
export type Tx = postgres.TransactionSql

export interface Env {
  DATABASE_URL: string
  HYPERDRIVE?: Hyperdrive
  JWT_SECRET: string
  ASSETS: Fetcher
}

export type Role = 'admin' | 'staff'

/** Nội dung JWT (kèm `typ` để phân biệt access và refresh khi ký/kiểm tra). */
export interface AuthUser {
  id: string
  username: string
  role: Role
  hotel_id: string | null
  branch_id: string | null
}

export interface AppEnv {
  Bindings: Env
  Variables: {
    sql: Sql
    user: AuthUser
  }
}
