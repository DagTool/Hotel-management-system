export type RoomType = 'single' | 'double' | 'triple' | 'suite' | 'vip'

export interface PlannedRoom {
  room_number: string
  floor: number
  type: RoomType
  base_price: number
  hourly_base_price: number
  hourly_extra_price: number
}

interface Allocation {
  startFloor: number
  endFloor: number
  roomCount: number
  type: RoomType
}

export interface RoomPlan {
  totalFloors: number
  rooms: PlannedRoom[]
}

const TYPE_PATTERNS = 'thường|standard|đơn|single|đôi|double|ba|triple|suite|gia đình|vip'

const PRICES: Record<RoomType, Pick<PlannedRoom, 'base_price' | 'hourly_base_price' | 'hourly_extra_price'>> = {
  vip: { base_price: 600000, hourly_base_price: 250000, hourly_extra_price: 70000 },
  suite: { base_price: 500000, hourly_base_price: 200000, hourly_extra_price: 60000 },
  triple: { base_price: 400000, hourly_base_price: 150000, hourly_extra_price: 50000 },
  double: { base_price: 300000, hourly_base_price: 100000, hourly_extra_price: 30000 },
  single: { base_price: 200000, hourly_base_price: 60000, hourly_extra_price: 20000 },
}

export function mapRoomType(raw: string): RoomType {
  const r = raw.toLowerCase()
  if (r.includes('vip')) return 'vip'
  if (r.includes('triple') || r.includes('ba')) return 'triple'
  if (r.includes('double') || r.includes('đôi')) return 'double'
  if (r.includes('suite') || r.includes('gia đình')) return 'suite'
  return 'single'
}

function parseSegmented(command: string, totalFloors: number): Allocation[] {
  const allocations: Allocation[] = []
  let lastFloorUsed = 0

  const first = command.match(new RegExp(`(\\d+)\\s*tầng đầu.*?(\\d+)\\s*phòng\\s*(${TYPE_PATTERNS})`, 'i'))
  if (first) {
    const floors = parseInt(first[1], 10)
    allocations.push({ startFloor: 1, endFloor: floors, roomCount: parseInt(first[2], 10), type: mapRoomType(first[3]) })
    lastFloorUsed = floors
  }

  const last = command.match(new RegExp(`(\\d+)\\s*tầng sau.*?(\\d+)\\s*phòng\\s*(${TYPE_PATTERNS})`, 'i'))
  if (last) {
    const floors = parseInt(last[1], 10)
    allocations.push({
      startFloor: lastFloorUsed + 1,
      endFloor: Math.max(lastFloorUsed + floors, totalFloors),
      roomCount: parseInt(last[2], 10),
      type: mapRoomType(last[3]),
    })
  }
  return allocations
}

function parseSingleFloor(command: string): Allocation[] {
  const match = command.match(
    new RegExp(`(\\d+)\\s*phòng\\s*(${TYPE_PATTERNS}).*?(?:ở|tại)\\s*tầng\\s*(\\d+)`, 'i'),
  )
  if (!match) return [{ startFloor: 1, endFloor: 1, roomCount: 5, type: 'single' }]
  const floor = parseInt(match[3], 10)
  return [{ startFloor: floor, endFloor: floor, roomCount: parseInt(match[1], 10), type: mapRoomType(match[2]) }]
}

/** Phân tích câu lệnh tiếng Việt ("10 tầng đầu mỗi tầng 10 phòng thường ...") thành danh sách phòng. */
export function planRooms(command: string): RoomPlan {
  const clean = command.toLowerCase()
  const floorMatch = clean.match(/(\d+)\s*tầng/)
  const totalFloors = floorMatch ? parseInt(floorMatch[1], 10) : 1

  const hasSegments = clean.includes('tầng đầu') || clean.includes('tầng sau')
  const allocations = hasSegments ? parseSegmented(clean, totalFloors) : parseSingleFloor(clean)

  const rooms: PlannedRoom[] = []
  for (const alloc of allocations) {
    for (let floor = alloc.startFloor; floor <= alloc.endFloor; floor++) {
      for (let n = 1; n <= alloc.roomCount; n++) {
        rooms.push({
          room_number: `${floor}${String(n).padStart(2, '0')}`,
          floor,
          type: alloc.type,
          ...PRICES[alloc.type],
        })
      }
    }
  }
  return { totalFloors, rooms }
}

/** 10 phòng mặc định (101-110) cho chi nhánh mới. */
export function defaultRooms(): PlannedRoom[] {
  return Array.from({ length: 10 }, (_, i) => ({
    room_number: `1${String(i + 1).padStart(2, '0')}`,
    floor: 1,
    type: 'single' as const,
    ...PRICES.single,
  }))
}
