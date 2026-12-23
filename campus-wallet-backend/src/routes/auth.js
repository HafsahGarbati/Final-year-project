const express = require('express');
const { register, login, getMe, changePin } = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const { registerRules, loginRules, changePinRules, validate } = require('../middleware/validation');
const { loginLimiter, changePinLimiter } = require('../middleware/rateLimit');

const router = express.Router();

// Public routes
router.post('/register', registerRules, validate, register);
router.post('/login', loginRules, validate, loginLimiter, login);

// Protected routes
router.get('/me', protect, getMe);
router.put('/change-pin', protect, changePinRules, validate, changePinLimiter, changePin);

module.exports = router;
