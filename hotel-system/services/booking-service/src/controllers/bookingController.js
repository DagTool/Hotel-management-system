const pool = require('../db')
const axios = require('axios')

const ROOM_SERVICE_URL = process.env.ROOM_SERVICE_URL || 'http://localhost:3002/api/rooms'
const ROOM_STATUS_URL = process.env.ROOM_STATUS_URL || 'http://localhost:3002/internal/rooms'
const GUEST_SERVICE_URL = process.env.GUEST_SERVICE_URL || 'http://localhost:3004/api/guests'
const PAYMENT_CHECKOUT_URL = process.env.PAYMENT_CHECKOUT_URL || 'http://localhost:3006/internal/payments/checkout'
const SERVICE_SVC_URL = process.env.SERVICE_SVC_URL || 'http://localhost:3003/api/services'
const HISTORY_SERVICE_URL = process.env.HISTORY_SERVICE_URL || 'http://localhost:3007/api/histories'
const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL || 'http://localhost:3001/api/auth'
const httpOptions = { timeout: 3000 }
const bookingTypes = ['hourly', 'daily', 'overnight']

const lockRoom = (client, roomId) =>
  client.query('SELECT pg_advisory_xact_lock(hashtext($1::text))', [roomId])

const findRoom = async (branchId, roomId) => {
  const { data } = await axios.get(ROOM_SERVICE_URL, { ...httpOptions, params: { branch_id: branchId } })
  return data.data.find((room) => room.id === roomId)
}

const changeRoomStatus = (roomId, branchId, from, status) =>
  axios.patch(ROOM_STATUS_URL + '/' + roomId + '/status', { branch_id: branchId, from, status }, httpOptions)

const logBooking = async (booking, roomNumber, action, performer) => {
  if (!performer) return
  let username = 'Unknown'
  try {
    const { data } = await axios.get(AUTH_SERVICE_URL + '/users/' + performer, httpOptions)
    if (data.success) username = data.data.username
  } catch (err) {
    console.error('Failed to get booking history username:', err.message)
  }
  try {
    await axios.post(HISTORY_SERVICE_URL, {
      branch_id: booking.branch_id,
      room_id: booking.room_id,
      room_number: roomNumber,
      booking_id: booking.id,
      action,
      performed_by: performer,
      performed_by_username: username,
    }, httpOptions)
  } catch (err) {
    console.error('Failed to write booking history:', err.message)
  }
}

const getBookings = async (req, res, next) => {
  try {
    const { branch_id, status, include_pending_checkout } = req.query
    if (!branch_id) return res.status(400).json({ success: false, message: 'branch_id is required' })

    let query = 'SELECT * FROM bookings WHERE branch_id = $1'
    const params = [branch_id]
    if (status) {
      query += status === 'active' && include_pending_checkout === 'true'
        ? " AND (status = $2 OR (status = 'completed' AND checkout_room_pending))"
        : ' AND status = $2'
      params.push(status)
    }
    const result = await pool.query(query + ' ORDER BY created_at DESC', params)
    res.json({ success: true, data: result.rows })
  } catch (err) {
    next(err)
  }
}

const checkIn = async (req, res, next) => {
  const { branch_id, room_id, guest_id, created_by, booking_type } = req.body
  if (!branch_id || !room_id || !guest_id || !created_by || !bookingTypes.includes(booking_type)) {
    return res.status(400).json({ success: false, message: 'Thông tin nhận phòng không hợp lệ' })
  }

  const client = await pool.connect()
  let roomChanged = false
  try {
    const { data } = await axios.get(GUEST_SERVICE_URL, { ...httpOptions, params: { branch_id } })
    const guest = data.data.find((item) => item.id === guest_id)
    if (!guest) return res.status(404).json({ success: false, message: 'Không tìm thấy khách trong chi nhánh' })
    if (guest.is_blacklisted) {
      return res.status(409).json({ success: false, message: 'Khách nằm trong danh sách hạn chế nhận phòng' })
    }

    await client.query('BEGIN')
    await lockRoom(client, room_id)
    const active = await client.query("SELECT id FROM bookings WHERE room_id = $1 AND status = 'active'", [room_id])
    const room = await findRoom(branch_id, room_id)
    if (active.rowCount || room?.status !== 'available') {
      await client.query('ROLLBACK')
      return res.status(409).json({ success: false, message: 'Chỉ có thể nhận phòng đang trống' })
    }
    // A previous checkout may have released the room just before its final marker was saved.
    await client.query('UPDATE bookings SET checkout_room_pending = FALSE WHERE room_id = $1 AND checkout_room_pending', [room_id])
    const { rows: [booking] } = await client.query(
      'INSERT INTO bookings (branch_id, room_id, guest_id, created_by, booking_type) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [branch_id, room_id, guest_id, created_by, booking_type]
    )
    await changeRoomStatus(room_id, branch_id, 'available', 'occupied')
    roomChanged = true
    await client.query('COMMIT')
    void logBooking(booking, room.room_number, 'check_in', created_by)
    res.status(201).json({ success: true, data: booking })
  } catch (err) {
    if (roomChanged) {
      try {
        await changeRoomStatus(room_id, branch_id, 'occupied', 'available')
      } catch (restoreError) {
        console.error('Failed to restore room after check-in error:', restoreError.message)
      }
    }
    await client.query('ROLLBACK')
    if (err.response?.status === 409) {
      return res.status(409).json({ success: false, message: 'Trạng thái phòng đã thay đổi' })
    }
    next(err)
  } finally {
    client.release()
  }
}

const calculateReceipt = async (booking, room, checkOutTime) => {
  const hours = Math.max(1, Math.ceil((checkOutTime - new Date(booking.check_in)) / 3600000))
  const roomPrice = booking.booking_type === 'hourly'
    ? Number(room.hourly_base_price) + (hours - 1) * Number(room.hourly_extra_price)
    : Math.ceil(hours / 24) * Number(room.base_price)
  const { data } = await axios.get(SERVICE_SVC_URL + '/booking/' + booking.id, httpOptions)
  if (!data.success || !Array.isArray(data.data)) throw new Error('Không thể đọc dịch vụ của booking')
  const servicePrice = data.data
    .filter((item) => item.status !== 'cancelled')
    .reduce((total, item) => total + Number(item.total_price), 0)
  return {
    stay_duration_hours: hours,
    room_price: roomPrice,
    service_price: servicePrice,
    total_amount: Math.round((roomPrice + servicePrice) * 100) / 100,
  }
}

const checkOut = async (req, res, next) => {
  const { id } = req.params
  const { checked_out_by, payment_method } = req.body
  if (!['cash', 'transfer', 'card'].includes(payment_method)) {
    return res.status(400).json({ success: false, message: 'Vui lòng chọn phương thức thanh toán' })
  }

  const client = await pool.connect()
  let booking
  let checkoutSaved = false
  let roomNumber
  let firstCheckout = false
  try {
    await client.query('BEGIN')
    const { rows: [lookup] } = await client.query('SELECT room_id FROM bookings WHERE id = $1', [id])
    if (!lookup) {
      await client.query('ROLLBACK')
      return res.status(404).json({ success: false, message: 'Không tìm thấy booking' })
    }

    await lockRoom(client, lookup.room_id)
    const { rows } = await client.query('SELECT * FROM bookings WHERE id = $1 FOR UPDATE', [id])
    booking = rows[0]
    if (booking.status === 'active') {
      const room = await findRoom(booking.branch_id, booking.room_id)
      if (!room) throw new Error('Không tìm thấy phòng của booking')
      roomNumber = room.room_number
      const checkOutTime = new Date()
      const receipt = await calculateReceipt(booking, room, checkOutTime)
      let paymentId = null
      // Reserve the payment before ending the stay. It is hidden until the booking commit succeeds.
      if (receipt.total_amount > 0) {
        const { data } = await axios.post(PAYMENT_CHECKOUT_URL, {
          branch_id: booking.branch_id, booking_id: booking.id, amount: receipt.total_amount, method: payment_method,
        }, httpOptions)
        paymentId = data.data?.id
        if (!paymentId) throw new Error('Không thể ghi giao dịch thanh toán')
      }
      const saved = await client.query(
        'UPDATE bookings SET check_out = $1, status = $2, total_amount = $3, checkout_receipt = $4, checkout_payment_id = $5, checkout_room_pending = TRUE WHERE id = $6 RETURNING *',
        [checkOutTime, 'completed', receipt.total_amount, JSON.stringify(receipt), paymentId, id]
      )
      booking = saved.rows[0]
      firstCheckout = true
    } else if (booking.status !== 'completed' || !booking.checkout_receipt) {
      await client.query('ROLLBACK')
      return res.status(409).json({ success: false, message: 'Booking đã kết thúc' })
    }
    await client.query('COMMIT')
    checkoutSaved = true
    if (firstCheckout) void logBooking(booking, roomNumber, 'check_out', checked_out_by)

    if (booking.checkout_room_pending) {
      // A retry uses the saved receipt and never recalculates or creates another payment.
      await client.query('BEGIN')
      await lockRoom(client, booking.room_id)
      const { rows: [saved] } = await client.query('SELECT * FROM bookings WHERE id = $1 FOR UPDATE', [id])
      if (saved.checkout_room_pending) {
        if (saved.checkout_payment_id) {
          const publishUrl = PAYMENT_CHECKOUT_URL.replace(/\/checkout$/, '/' + saved.checkout_payment_id + '/publish')
          await axios.patch(publishUrl, {}, httpOptions)
        }
        const room = await findRoom(saved.branch_id, saved.room_id)
        if (room?.status === 'occupied') {
          await changeRoomStatus(saved.room_id, saved.branch_id, 'occupied', 'cleaning')
        }
        await client.query('UPDATE bookings SET checkout_room_pending = FALSE WHERE id = $1', [id])
      }
      await client.query('COMMIT')
      booking.checkout_room_pending = false
    }
    res.json({ success: true, data: booking, receipt: booking.checkout_receipt, payment_id: booking.checkout_payment_id })
  } catch (err) {
    await client.query('ROLLBACK')
    console.error('Check-out error:', err.message)
    res.status(502).json({
      success: false,
      message: checkoutSaved
        ? 'Đã lưu hóa đơn. Hãy bấm lại để hoàn tất giao dịch và cập nhật phòng.'
        : 'Chưa thể hoàn tất trả phòng. Hãy thử lại, hệ thống sẽ dùng lại giao dịch nếu đã tạo.',
    })
  } finally {
    client.release()
  }
}

module.exports = { getBookings, checkIn, checkOut }
