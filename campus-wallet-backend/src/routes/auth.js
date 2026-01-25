const express = require('express');
const { register, login, getMe, changePin, searchUsers } = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const { registerRules, loginRules, validate } = require('../middleware/validation');

const router = express.Router();

// Public routes
router.post('/register', registerRules, validate, register);
router.post('/login', loginRules, validate, login);

// Protected routes
router.get('/me', protect, getMe);
router.put('/change-pin', protect, changePin);
router.get('/users', protect, searchUsers); // User search for Send Money feature

module.exports = router;
