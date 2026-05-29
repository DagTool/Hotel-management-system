const pool = require('../db')
const { v4: uuidv4 } = require('uuid')

// POST /api/histories
const createLog = async (req, res, next) => {
  try {
    const {
      branch_id,
      room_id,
      room_number,
      booking_id,
      action,
      performed_by,
      performed_by_username,
    } = req.body

    if (!branch_id || !room_id || !room_number || !booking_id || !action || !performed_by || !performed_by_username) {
      return res.status(400).json({
        success: false,
        message: 'Missing required logging fields',
      })
    }

    const allowedActions = ['check_in', 'check_out']
    if (!allowedActions.includes(action)) {
      return res.status(400).json({
        success: false,
        message: `Action must be one of: ${allowedActions.join(', ')}`,
      })
    }

    const result = await pool.query(
      `INSERT INTO history_logs (id, branch_id, room_id, room_number, booking_id, action, performed_by, performed_by_username, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW()) RETURNING *`,
      [uuidv4(), branch_id, room_id, room_number, booking_id, action, performed_by, performed_by_username]
    )

    res.status(201).json({
      success: true,
      data: result.rows[0],
    })
  } catch (err) {
    next(err)
  }
}

// GET /api/histories?branch_id=...
const getLogs = async (req, res, next) => {
  try {
    const { branch_id } = req.query

    if (!branch_id) {
      return res.status(400).json({
        success: false,
        message: 'branch_id is required',
      })
    }

    const result = await pool.query(
      `SELECT * FROM history_logs
       WHERE branch_id = $1
       ORDER BY created_at DESC`,
      [branch_id]
    )

    res.json({
      success: true,
      data: result.rows,
    })
  } catch (err) {
    next(err)
  }
}

module.exports = {
  createLog,
  getLogs,
}
