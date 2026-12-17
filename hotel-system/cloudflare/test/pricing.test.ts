import { describe, expect, it } from 'vitest'
import { calculateRoomCharge } from '../src/lib/pricing'

const room = { base_price: '200000.00', hourly_base_price: '60000.00', hourly_extra_price: '20000.00' }
const at = (iso: string) => new Date(iso)

describe('calculateRoomCharge', () => {
  it('charges only the base hourly price for a stay of one hour or less', () => {
    const result = calculateRoomCharge('hourly', at('2026-12-17T10:00:00Z'), at('2026-12-17T10:40:00Z'), room)
    expect(result).toEqual({ stayHours: 1, roomPrice: 60000 })
  })

  it('adds the extra hourly price for every hour after the first, rounding partial hours up', () => {
    const result = calculateRoomCharge('hourly', at('2026-12-17T10:00:00Z'), at('2026-12-17T12:10:00Z'), room)
    expect(result).toEqual({ stayHours: 3, roomPrice: 60000 + 2 * 20000 })
  })

  it('charges one day for a daily stay shorter than 24 hours', () => {
    const result = calculateRoomCharge('daily', at('2026-12-17T10:00:00Z'), at('2026-12-17T18:00:00Z'), room)
    expect(result.roomPrice).toBe(200000)
  })

  it('charges a second day once the stay passes 24 hours', () => {
    const result = calculateRoomCharge('daily', at('2026-12-17T10:00:00Z'), at('2026-12-18T11:00:00Z'), room)
    expect(result).toEqual({ stayHours: 25, roomPrice: 400000 })
  })

  it('bills an overnight stay at the daily rate', () => {
    const result = calculateRoomCharge('overnight', at('2026-12-17T22:00:00Z'), at('2026-12-18T08:00:00Z'), room)
    expect(result.roomPrice).toBe(200000)
  })

  it('still charges a minimum of one day when check-out is immediate', () => {
    const result = calculateRoomCharge('daily', at('2026-12-17T10:00:00Z'), at('2026-12-17T10:00:00Z'), room)
    expect(result.roomPrice).toBe(200000)
  })
})
