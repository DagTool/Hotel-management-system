const pool = require('../db')
const axios = require('axios')
const { v4: uuidv4 } = require('uuid')

const BOOKING_SERVICE_URL = process.env.BOOKING_SERVICE_URL || 'http://localhost:3005/api/bookings'
const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL || 'http://localhost:3001/api/auth'
const PAYMENT_METHODS = ['cash', 'transfer', 'card']
const ALREADY_PAID = 'Booking đã được thanh toán thành công trước đó'

const loadBooking = async (branchId, bookingId) => {
  const { data } = await axios.get(BOOKING_SERVICE_URL, { params: { branch_id: branchId }, timeout: 3000 })
  return data.data.find((booking) => booking.id === bookingId)
}

const requirePaymentAdmin = async (req, res, next) => {
  const authorization = req.get('authorization')
  if (!authorization) return res.status(401).json({ success: false, message: 'Vui lòng đăng nhập' })
  try {
    const { data } = await axios.get(`${AUTH_SERVICE_URL}/me`, { headers: { authorization }, timeout: 3000 })
    const user = data.data?.user
    if (user?.role !== 'admin' || !user.branch_id) {
      return res.status(403).json({ success: false, message: 'Chỉ quản trị viên của chi nhánh mới được xử lý thanh toán' })
    }
    req.paymentBranchId = user.branch_id
    next()
  } catch (err) {
    if ([401, 403].includes(err.response?.status)) {
      return res.status(401).json({ success: false, message: 'Phiên đăng nhập không hợp lệ' })
    }
    next(err)
  }
}

// GET /api/payments?branch_id=...&booking_id=...
const getPayments = async (req, res, next) => {
  try {
    const { branch_id, booking_id } = req.query

    if (!branch_id) {
      return res.status(400).json({ success: false, message: 'branch_id is required' })
    }

    let query = 'SELECT * FROM payments WHERE branch_id = $1 AND NOT checkout_staged'
    const params = [branch_id]

    if (booking_id) {
      query += ' AND booking_id = $2'
      params.push(booking_id)
    }

    query += ' ORDER BY created_at DESC'

    const result = await pool.query(query, params)
    res.json({ success: true, data: result.rows })
  } catch (err) {
    next(err)
  }
}

// GET /api/payments/:id
const getPaymentById = async (req, res, next) => {
  try {
    const { id } = req.params
    const result = await pool.query('SELECT * FROM payments WHERE id = $1 AND NOT checkout_staged', [id])

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Payment not found' })
    }

    res.json({ success: true, data: result.rows[0] })
  } catch (err) {
    next(err)
  }
}

const savePayment = async (req, res, next, staged) => {
  const { branch_id, booking_id, amount, method, note } = req.body
  if (!branch_id || !booking_id || !PAYMENT_METHODS.includes(method)) {
    return res.status(400).json({ success: false, message: 'Chi nhánh, booking hoặc phương thức thanh toán không hợp lệ' })
  }

  let client
  try {
    let total = Number(amount)
    if (!staged) {
      const booking = await loadBooking(branch_id, booking_id)
      if (!booking || booking.status !== 'completed' || !(Number(booking.total_amount) > 0)) {
        return res.status(409).json({ success: false, message: 'Booking chưa có hóa đơn cần thanh toán' })
      }
      total = Number(booking.total_amount)
      if (amount !== undefined && Number(amount) !== total) {
        return res.status(400).json({ success: false, message: 'Số tiền không khớp với hóa đơn' })
      }
    }
    if (!Number.isFinite(total) || total <= 0) {
      return res.status(400).json({ success: false, message: 'Số tiền thanh toán không hợp lệ' })
    }

    client = await pool.connect()
    await client.query('BEGIN')
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1::text))', [booking_id])
    const { rows: [existing] } = await client.query(
      `SELECT * FROM payments WHERE booking_id = $1 AND branch_id = $2 AND status IN ('pending', 'success')
       ORDER BY (status = 'success') DESC, created_at, id LIMIT 1 FOR UPDATE`,
      [booking_id, branch_id]
    )
    if (existing?.status === 'success') {
      await client.query('ROLLBACK')
      return res.status(409).json({ success: false, message: ALREADY_PAID })
    }

    let payment = existing
    if (!payment) {
      const { rows } = await client.query(
        `INSERT INTO payments (id, branch_id, booking_id, amount, method, note, checkout_staged)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [uuidv4(), branch_id, booking_id, total, method, note || null, staged]
      )
      payment = rows[0]
    } else if (staged || payment.checkout_staged) {
      const { rows } = await client.query(
        'UPDATE payments SET amount = $1, method = $2, checkout_staged = $3 WHERE id = $4 RETURNING *',
        [total, staged ? method : payment.method, staged, payment.id]
      )
      payment = rows[0]
    }

    await client.query('COMMIT')
    res.status(existing ? 200 : 201).json({ success: true, data: payment })
  } catch (err) {
    if (client) await client.query('ROLLBACK')
    next(err)
  } finally {
    client?.release()
  }
}

const createPayment = (req, res, next) => savePayment(req, res, next, false)
const stageCheckoutPayment = (req, res, next) => savePayment(req, res, next, true)

const publishCheckoutPayment = async (req, res, next) => {
  try {
    const { id } = req.params
    // Skip the UPDATE on a retry so updated_at still records the confirmation time.
    const { rowCount } = await pool.query('UPDATE payments SET checkout_staged = FALSE WHERE id = $1 AND checkout_staged', [id])
    if (!rowCount) {
      const existing = await pool.query('SELECT id FROM payments WHERE id = $1', [id])
      if (!existing.rowCount) return res.status(404).json({ success: false, message: 'Payment not found' })
    }
    res.json({ success: true })
  } catch (err) {
    next(err)
  }
}

// PATCH /api/payments/:id/confirm
// Xác nhận thanh toán thành công (từ pending → success)
const confirmPayment = async (req, res, next) => {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const { id } = req.params

    const paymentRes = await client.query(
      "SELECT * FROM payments WHERE id = $1 AND branch_id = $2 AND status = 'pending' AND NOT checkout_staged",
      [id, req.paymentBranchId]
    )

    if (paymentRes.rows.length === 0) {
      await client.query('ROLLBACK')
      return res.status(404).json({
        success: false,
        message: 'Payment not found or not in pending status',
      })
    }

    const { booking_id } = paymentRes.rows[0]
    const booking = await loadBooking(req.paymentBranchId, booking_id)
    if (booking?.status !== 'completed') {
      await client.query('ROLLBACK')
      return res.status(409).json({ success: false, message: 'Cần hoàn tất trả phòng trước khi xác nhận thanh toán' })
    }
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1::text))', [booking_id])
    const paid = await client.query("SELECT 1 FROM payments WHERE booking_id = $1 AND status = 'success'", [booking_id])
    if (paid.rowCount) {
      await client.query('ROLLBACK')
      return res.status(409).json({ success: false, message: ALREADY_PAID })
    }
    const result = await client.query(
      "UPDATE payments SET status = 'success' WHERE id = $1 AND status = 'pending' AND NOT checkout_staged RETURNING *",
      [id]
    )

    await client.query('COMMIT')
    if (!result.rowCount) return res.status(409).json({ success: false, message: 'Giao dịch đã được xử lý' })
    res.json({ success: true, data: result.rows[0] })
  } catch (err) {
    await client.query('ROLLBACK')
    next(err)
  } finally {
    client.release()
  }
}

// PATCH /api/payments/:id/fail
// Đánh dấu thanh toán thất bại
const failPayment = async (req, res, next) => {
  try {
    const { id } = req.params

    const result = await pool.query(
      "UPDATE payments SET status = 'failed' WHERE id = $1 AND branch_id = $2 AND status = 'pending' AND NOT checkout_staged RETURNING *",
      [id, req.paymentBranchId]
    )

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Payment not found or not in pending status',
      })
    }

    res.json({ success: true, data: result.rows[0] })
  } catch (err) {
    next(err)
  }
}

// GET /api/payments/report?branch_id=...&from=...&to=...
// Báo cáo doanh thu theo khoảng thời gian
const getRevenueReport = async (req, res, next) => {
  try {
    const { branch_id, from, to } = req.query

    if (!branch_id) {
      return res.status(400).json({ success: false, message: 'branch_id is required' })
    }

    let filters = 'WHERE branch_id = $1 AND NOT checkout_staged'
    const params = [branch_id]
    if (from) {
      params.push(from)
      filters += ` AND created_at >= $${params.length}`
    }
    if (to) {
      params.push(to)
      filters += ` AND created_at <= $${params.length}`
    }
    const totals = `
      SELECT
        COUNT(*) FILTER (WHERE status = 'success') AS total_transactions,
        COALESCE(SUM(amount) FILTER (WHERE status = 'success'), 0) AS total_revenue,
        COALESCE(SUM(amount) FILTER (WHERE status = 'pending'), 0) AS pending_amount`
    const result = await pool.query(
      `${totals}, method, DATE_TRUNC('day', created_at) AS date
       FROM payments ${filters} GROUP BY method, date ORDER BY date DESC`, params
    )
    const summaryRes = await pool.query(`${totals} FROM payments ${filters}`, params)

    res.json({
      success: true,
      summary: summaryRes.rows[0],
      breakdown: result.rows,
    })
  } catch (err) {
    next(err)
  }
}

module.exports = {
  getPayments,
  getPaymentById,
  createPayment,
  stageCheckoutPayment,
  publishCheckoutPayment,
  requirePaymentAdmin,
  confirmPayment,
  failPayment,
  getRevenueReport,
}
