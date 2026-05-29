const { Pool } = require('pg')
require('dotenv').config()

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
})

pool.on('connect', () => {
  console.log('PostgreSQL connected (History Service)')
})

pool.on('error', (err) => {
  console.error('PostgreSQL error (History Service):', err.message)
})

module.exports = pool
