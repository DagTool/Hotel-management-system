import { describe, expect, it } from 'vitest'
import { defaultRooms, mapRoomType, planRooms } from '../src/lib/room-generator'

describe('mapRoomType', () => {
  it.each([
    ['phòng vip', 'vip'],
    ['triple', 'triple'],
    ['phòng đôi', 'double'],
    ['suite', 'suite'],
    ['gia đình', 'suite'],
    ['thường', 'single'],
  ])('maps "%s" to %s', (raw, expected) => {
    expect(mapRoomType(raw)).toBe(expected)
  })
})

describe('planRooms', () => {
  it('generates rooms for a single floor from "N phòng <loại> ở tầng X"', () => {
    const plan = planRooms('tạo 3 phòng triple ở tầng 3')
    expect(plan.rooms.map((r) => r.room_number)).toEqual(['301', '302', '303'])
    expect(plan.rooms.every((r) => r.type === 'triple' && r.floor === 3)).toBe(true)
  })

  it('splits floors into the first and last segments with different room types', () => {
    const plan = planRooms('Khách sạn 4 tầng: 2 tầng đầu mỗi tầng 2 phòng thường, 2 tầng sau mỗi tầng 1 phòng vip')
    expect(plan.totalFloors).toBe(4)
    expect(plan.rooms.map((r) => `${r.room_number}:${r.type}`)).toEqual([
      '101:single',
      '102:single',
      '201:single',
      '202:single',
      '301:vip',
      '401:vip',
    ])
  })

  it('applies the price list of the matched room type', () => {
    const [room] = planRooms('1 phòng vip ở tầng 5').rooms
    expect(room).toMatchObject({ base_price: 600000, hourly_base_price: 250000, hourly_extra_price: 70000 })
  })

  it('falls back to 5 single rooms on floor 1 when nothing can be parsed', () => {
    const plan = planRooms('xin chào')
    expect(plan.rooms).toHaveLength(5)
    expect(plan.rooms[0]).toMatchObject({ room_number: '101', floor: 1, type: 'single' })
  })
})

describe('defaultRooms', () => {
  it('creates rooms 101 through 110 priced as single rooms', () => {
    const rooms = defaultRooms()
    expect(rooms).toHaveLength(10)
    expect(rooms[0].room_number).toBe('101')
    expect(rooms[9].room_number).toBe('110')
    expect(rooms.every((r) => r.base_price === 200000)).toBe(true)
  })
})
