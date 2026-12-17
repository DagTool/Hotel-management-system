const MS_PER_HOUR = 60 * 60 * 1000
const HOURS_PER_DAY = 24

export type BookingType = 'hourly' | 'daily' | 'overnight'

export interface RoomPrices {
  base_price: string | number
  hourly_base_price: string | number
  hourly_extra_price: string | number
}

export interface RoomCharge {
  stayHours: number
  roomPrice: number
}

/** Làm tròn lên theo giờ; hourly = giờ đầu + phụ thu các giờ sau, còn lại tính theo ngày (tối thiểu 1). */
export function calculateRoomCharge(
  bookingType: BookingType,
  checkIn: Date,
  checkOut: Date,
  room: RoomPrices,
): RoomCharge {
  const stayHours = Math.ceil((checkOut.getTime() - checkIn.getTime()) / MS_PER_HOUR)

  if (bookingType === 'hourly') {
    const base = Number(room.hourly_base_price)
    const extraHours = Math.max(0, stayHours - 1)
    return { stayHours, roomPrice: base + extraHours * Number(room.hourly_extra_price) }
  }

  const days = Math.max(1, Math.ceil(stayHours / HOURS_PER_DAY))
  return { stayHours, roomPrice: days * Number(room.base_price) }
}
