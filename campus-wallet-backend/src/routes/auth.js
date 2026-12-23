const express = require('express');
const { register, login, getMe, changePin } = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const { registerRules, loginRules, changePinRules, validate } = require('../middleware/validation');
const { pinLimiter } = require('../middleware/rateLimit');

const router = express.Router();

// The limiter must count against the signed-in user, not an ID they made up
const ignoreBodyId = (req, res, next) => {
    delete req.body.studentId;
    next();
};

// Public routes
router.post('/register', registerRules, validate, register);
router.post('/login', loginRules, validate, pinLimiter, login);

// Protected routes
router.get('/me', protect, getMe);
router.put('/change-pin', protect, changePinRules, validate, ignoreBodyId, pinLimiter, changePin);

module.exports = router;
