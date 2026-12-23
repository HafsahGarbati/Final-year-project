const { rateLimit } = require('express-rate-limit');

/**
 * A PIN has only 10,000 combinations, so cap failed attempts per account.
 * Keyed by account rather than IP: a whole campus can share one address, and
 * switching devices must not buy an attacker more guesses.
 */
const pinLimiter = (keyGenerator) => rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator,
    message: {
        success: false,
        message: 'Too many failed PIN attempts. Try again in 15 minutes.'
    }
});

exports.loginLimiter = pinLimiter(req => String(req.body.studentId).toUpperCase());
exports.changePinLimiter = pinLimiter(req => req.user.id);
