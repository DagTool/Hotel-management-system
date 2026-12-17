import type { Sql, Tx } from '../types'
import { defaultRooms } from './room-generator'

const INVITE_TTL_DAYS = 7
const INVITE_SUFFIX_LENGTH = 10
const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export interface HotelSetup {
  hotelId: string
  branchId: string
  inviteCode: string
}

/** Mã mời sinh bằng CSPRNG (mã này cho phép tạo tài khoản nhân viên nên không dùng Math.random). */
export function newInviteCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(INVITE_SUFFIX_LENGTH))
  const suffix = [...bytes].map((b) => INVITE_ALPHABET[b % INVITE_ALPHABET.length]).join('')
  return `INV-${suffix}`
}

export function inviteExpiry(): Date {
  return new Date(Date.now() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000)
}

/** Tạo khách sạn, chi nhánh chính và 10 phòng mặc định. Gọi trong transaction của caller. */
export async function createHotelAndBranch(tx: Tx, hotelName: string): Promise<HotelSetup> {
  const hotelId = crypto.randomUUID()
  const branchId = crypto.randomUUID()
  const inviteCode = newInviteCode()

  await tx`insert into auth_svc.hotels (id, name) values (${hotelId}, ${hotelName})`
  await tx`
    insert into auth_svc.branches (id, hotel_id, name, invite_code, invite_code_expires_at)
    values (${branchId}, ${hotelId}, 'Chi nhánh chính', ${inviteCode}, ${inviteExpiry()})`

  const rooms = defaultRooms().map((room) => ({ ...room, branch_id: branchId }))
  await tx`
    insert into room_svc.rooms ${tx(rooms, 'branch_id', 'room_number', 'floor', 'type', 'base_price', 'hourly_base_price', 'hourly_extra_price')}`

  return { hotelId, branchId, inviteCode }
}

export async function listAdminHotels(sql: Sql | Tx, adminId: string) {
  return sql`
    select h.id, h.name, h.created_at,
           (select count(*) from auth_svc.branches b where b.hotel_id = h.id) as branch_count
    from auth_svc.hotels h
    join auth_svc.admin_hotels ah on ah.hotel_id = h.id
    where ah.admin_id = ${adminId}
    order by h.created_at asc`
}
