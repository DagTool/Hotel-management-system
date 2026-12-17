const express = require('express')
const router = express.Router()
const {
  getPayments,
  getPaymentById,
  createPayment,
  requirePaymentAdmin,
  confirmPayment,
  failPayment,
  getRevenueReport,
} = require('../controllers/paymentController')

router.get('/report', getRevenueReport)      // GET /api/payments/report?branch_id=...
router.get('/', getPayments)                 // GET /api/payments?branch_id=...
router.get('/:id', getPaymentById)           // GET /api/payments/:id
router.post('/', createPayment)              // POST /api/payments
router.patch('/:id/confirm', requirePaymentAdmin, confirmPayment)
router.patch('/:id/fail', requirePaymentAdmin, failPayment)

module.exports = router
