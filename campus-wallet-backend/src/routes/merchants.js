const express = require('express');
const { processPayment, findStudent, getSales, getStats } = require('../controllers/merchantController');
const { protect, authorize } = require('../middleware/auth');
const { processPaymentRules, salesRules, validate } = require('../middleware/validation');
const { pinLimiter } = require('../middleware/rateLimit');

const router = express.Router();

// All routes require authentication and merchant role
router.use(protect);
router.use(authorize('merchant'));

router.post('/process-payment', processPaymentRules, validate, pinLimiter, processPayment);
router.get('/students/:studentId', findStudent);
router.get('/sales', salesRules, validate, getSales);
router.get('/stats', getStats);

module.exports = router;
