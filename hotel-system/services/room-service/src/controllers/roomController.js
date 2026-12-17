const pool = require('../db')

// --- Room Classes ---

const getRoomClasses = async (req, res, next) => {
  try {
    const { branch_id } = req.query
    if (!branch_id) {
      return res.status(400).json({ success: false, message: 'branch_id is required' })
    }

    const result = await pool.query('SELECT * FROM room_classes WHERE branch_id = $1 ORDER BY base_price ASC', [branch_id])
    res.json({ success: true, data: result.rows })
  } catch (err) {
    next(err)
  }
}

const createRoomClass = async (req, res, next) => {
  try {
    const { branch_id, name, base_price, hourly_base_price, hourly_extra_price } = req.body
    if (!branch_id || !name || !base_price) {
      return res.status(400).json({ success: false, message: 'branch_id, name, and base_price are required' })
    }

    const result = await pool.query(
      'INSERT INTO room_classes (branch_id, name, base_price, hourly_base_price, hourly_extra_price) VALUES ($1, $2, $3, COALESCE($4, 100000), COALESCE($5, 30000)) RETURNING *',
      [branch_id, name, base_price, hourly_base_price, hourly_extra_price]
    )
    res.status(201).json({ success: true, data: result.rows[0] })
  } catch (err) {
    if (err.code === '23505') { // unique violation
      return res.status(400).json({ success: false, message: 'Room class name already exists for this branch' })
    }
    next(err)
  }
}

// --- Rooms ---

const getRooms = async (req, res, next) => {
  try {
    const { branch_id } = req.query
    if (!branch_id) {
      return res.status(400).json({ success: false, message: 'branch_id is required' })
    }

    const query = `
      SELECT *
      FROM rooms
      WHERE branch_id = $1
      ORDER BY floor, room_number
    `
    const result = await pool.query(query, [branch_id])
    res.json({ success: true, data: result.rows })
  } catch (err) {
    next(err)
  }
}

const createRoom = async (req, res, next) => {
  try {
    const { branch_id, room_number, floor, type, base_price, hourly_base_price, hourly_extra_price } = req.body
    if (!branch_id || !room_number || floor === undefined) {
      return res.status(400).json({ success: false, message: 'Missing required fields' })
    }

    const result = await pool.query(
      'INSERT INTO rooms (branch_id, room_number, floor, type, base_price, hourly_base_price, hourly_extra_price) VALUES ($1, $2, $3, $4, COALESCE($5, 0), COALESCE($6, 0), COALESCE($7, 0)) RETURNING *',
      [branch_id, room_number, floor, type, base_price, hourly_base_price, hourly_extra_price]
    )
    res.status(201).json({ success: true, data: result.rows[0] })
  } catch (err) {
    if (err.code === '23505') {
      return res.status(400).json({ success: false, message: 'Room number already exists in this branch' })
    }
    next(err)
  }
}

const updateRoom = async (req, res, next) => {
  try {
    const { id } = req.params
    const { room_number, floor, type, base_price, hourly_base_price, hourly_extra_price, note } = req.body
    if (note !== undefined && (typeof note !== 'string' || note.length > 1000 || note.includes('\0'))) {
      return res.status(400).json({ success: false, message: 'Ghi chú phải là văn bản hợp lệ, tối đa 1.000 ký tự' })
    }

    const result = await pool.query(
      `UPDATE rooms SET room_number = COALESCE($1, room_number), floor = COALESCE($2, floor),
         type = COALESCE($3, type), base_price = COALESCE($4, base_price),
         hourly_base_price = COALESCE($5, hourly_base_price), hourly_extra_price = COALESCE($6, hourly_extra_price),
         note = COALESCE($7, note) WHERE id = $8 RETURNING *`,
      [room_number, floor, type, base_price, hourly_base_price, hourly_extra_price, note?.trim(), id]
    )

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Room not found' })
    }

    res.json({ success: true, data: result.rows[0] })
  } catch (err) {
    next(err)
  }
}

const updateRoomStatus = async (req, res, next) => {
  try {
    const { id } = req.params
    const { status } = req.body
    const allowedStatuses = ['available', 'occupied', 'cleaning', 'maintenance']

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status' })
    }
    if (status === 'occupied') {
      return res.status(409).json({ success: false, message: 'Dùng chức năng nhận phòng để đổi trạng thái' })
    }

    const result = await pool.query(
      "UPDATE rooms SET status = $1 WHERE id = $2 AND status <> 'occupied' RETURNING *",
      [status, id]
    )

    if (result.rows.length === 0) {
      return res.status(409).json({ success: false, message: 'Phòng không tồn tại hoặc cần trả phòng trước' })
    }

    res.json({ success: true, data: result.rows[0] })
  } catch (err) {
    next(err)
  }
}

const updateBookingRoomStatus = async (req, res, next) => {
  try {
    const { branch_id, from, status } = req.body
    const result = await pool.query(
      'UPDATE rooms SET status = $1 WHERE id = $2 AND branch_id = $3 AND status = $4 RETURNING *',
      [status, req.params.id, branch_id, from]
    )
    if (!result.rows[0]) {
      return res.status(409).json({ success: false, message: 'Trạng thái phòng đã thay đổi' })
    }
    res.json({ success: true, data: result.rows[0] })
  } catch (err) {
    next(err)
  }
}

const deleteRoom = async (req, res, next) => {
  try {
    const { id } = req.params
    const result = await pool.query('DELETE FROM rooms WHERE id = $1 RETURNING *', [id])
    
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Room not found' })
    }

    res.json({ success: true, message: 'Room deleted successfully' })
  } catch (err) {
    next(err)
  }
}

const mapRoomType = (raw) => {
  const r = raw.toLowerCase()
  if (r.includes('vip')) return 'vip'
  if (r.includes('triple') || r.includes('ba')) return 'triple'
  if (r.includes('double') || r.includes('đôi')) return 'double'
  if (r.includes('suite') || r.includes('gia đình')) return 'suite'
  return 'single'
}

const getPricesForType = (type) => {
  switch (type) {
    case 'vip':
      return { basePrice: 600000, hourlyBasePrice: 250000, hourlyExtraPrice: 70000 }
    case 'suite':
      return { basePrice: 500000, hourlyBasePrice: 200000, hourlyExtraPrice: 60000 }
    case 'triple':
      return { basePrice: 400000, hourlyBasePrice: 150000, hourlyExtraPrice: 50000 }
    case 'double':
      return { basePrice: 300000, hourlyBasePrice: 100000, hourlyExtraPrice: 30000 }
    case 'single':
    default:
      return { basePrice: 200000, hourlyBasePrice: 60000, hourlyExtraPrice: 20000 }
  }
}

const aiGenerateRooms = async (req, res, next) => {
  try {
    const { branch_id, command } = req.body
    if (!branch_id || !command) {
      return res.status(400).json({ success: false, message: 'branch_id and command are required' })
    }

    const cleanCommand = command.toLowerCase()
    
    let totalFloors = 1
    let allocations = []

    // 1. Detect total floors
    const floorMatch = cleanCommand.match(/(\d+)\s*tầng/)
    if (floorMatch) {
      totalFloors = parseInt(floorMatch[1], 10)
    }

    const typePatterns = 'thường|standard|đơn|single|đôi|double|ba|triple|suite|gia đình|vip'

    // 2. Parse Vietnamese range segments
    const hasSegments = cleanCommand.includes('tầng đầu') || cleanCommand.includes('tầng sau')

    if (hasSegments) {
      // Find first range (e.g. "10 tầng đầu ... 10 phòng thường")
      const firstMatch = cleanCommand.match(new RegExp(`(\\d+)\\s*tầng đầu.*?(\\d+)\\s*phòng\\s*(${typePatterns})`, 'i'))
      let lastFloorUsed = 0
      if (firstMatch) {
        const count = parseInt(firstMatch[1], 10)
        const roomCount = parseInt(firstMatch[2], 10)
        const rawType = firstMatch[3]
        const type = mapRoomType(rawType)
        
        allocations.push({
          startFloor: 1,
          endFloor: count,
          roomCount,
          type
        })
        lastFloorUsed = count
      }

      // Find second range (e.g. "10 tầng sau ... 5 phòng vip")
      const lastMatch = cleanCommand.match(new RegExp(`(\\d+)\\s*tầng sau.*?(\\d+)\\s*phòng\\s*(${typePatterns})`, 'i'))
      if (lastMatch) {
        const count = parseInt(lastMatch[1], 10)
        const roomCount = parseInt(lastMatch[2], 10)
        const rawType = lastMatch[3]
        const type = mapRoomType(rawType)

        allocations.push({
          startFloor: lastFloorUsed + 1,
          endFloor: Math.max(lastFloorUsed + count, totalFloors),
          roomCount,
          type
        })
      }
    } else {
      // Simple format: e.g. "5 phòng thường ở tầng 3" or "tạo 3 phòng triple ở tầng 3"
      const singleMatch = cleanCommand.match(new RegExp(`(\\d+)\\s*phòng\\s*(${typePatterns}).*?(?:ở|tại)\\s*tầng\\s*(\\d+)`, 'i'))
      if (singleMatch) {
        const roomCount = parseInt(singleMatch[1], 10)
        const rawType = singleMatch[2]
        const floor = parseInt(singleMatch[3], 10)
        const type = mapRoomType(rawType)
        allocations.push({
          startFloor: floor,
          endFloor: floor,
          roomCount,
          type
        })
      } else {
        // Standard default allocation
        allocations.push({
          startFloor: 1,
          endFloor: 1,
          roomCount: 5,
          type: 'single'
        })
      }
    }

    // 3. Build array of rooms
    const roomsToInsert = []
    for (const alloc of allocations) {
      const prices = getPricesForType(alloc.type)

      for (let f = alloc.startFloor; f <= alloc.endFloor; f++) {
        for (let r = 1; r <= alloc.roomCount; r++) {
          const suffix = r.toString().padStart(2, '0')
          const roomNumber = `${f}${suffix}`
          
          roomsToInsert.push({
            branch_id,
            room_number: roomNumber,
            floor: f,
            type: alloc.type,
            base_price: prices.basePrice,
            hourly_base_price: prices.hourlyBasePrice,
            hourly_extra_price: prices.hourlyExtraPrice
          })
        }
      }
    }

    if (roomsToInsert.length === 0) {
      return res.status(400).json({ success: false, message: 'Could not parse any rooms to generate.' })
    }

    // 4. Database execution
    const client = await pool.connect()
    let skippedCount = 0
    const insertedRooms = []

    try {
      await client.query('BEGIN')
      
      for (const rm of roomsToInsert) {
        try {
          const resInsert = await client.query(
            `INSERT INTO rooms (branch_id, room_number, floor, type, base_price, hourly_base_price, hourly_extra_price) 
             VALUES ($1, $2, $3, $4, $5, $6, $7) 
             RETURNING *`,
            [rm.branch_id, rm.room_number, rm.floor, rm.type, rm.base_price, rm.hourly_base_price, rm.hourly_extra_price]
          )
          insertedRooms.push(resInsert.rows[0])
        } catch (insertErr) {
          if (insertErr.code === '23505') {
            skippedCount++
          } else {
            throw insertErr
          }
        }
      }
      
      await client.query('COMMIT')
      
      res.status(201).json({
        success: true,
        message: `AI bulk generation completed successfully!`,
        stats: {
          parsedCommand: command,
          totalFloors,
          roomsRequested: roomsToInsert.length,
          roomsCreated: insertedRooms.length,
          roomsSkipped: skippedCount
        },
        data: insertedRooms
      })
    } catch (transactionErr) {
      await client.query('ROLLBACK')
      throw transactionErr
    } finally {
      client.release()
    }
  } catch (err) {
    next(err)
  }
}

module.exports = {
  getRoomClasses,
  createRoomClass,
  getRooms,
  createRoom,
  updateRoom,
  updateRoomStatus,
  updateBookingRoomStatus,
  deleteRoom,
  aiGenerateRooms
}
