const { rateLimit } = require('express-rate-limit');

/**
 * A PIN has only 10,000 combinations, so cap wrong guesses per account.
 * Keyed by account rather than IP: a whole campus can share one address, and
 * switching devices must not buy an attacker more guesses.
 *
 * Login, change-pin and merchant payments share this one counter, so none of
 * them offers extra guesses. Controllers set res.locals.wrongPin on a bad PIN;
 * other failures (insufficient balance, for example) are not counted.
 */
exports.pinLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    requestWasSuccessful: (req, res) => !res.locals.wrongPin,
    standardHeaders: true,
    legacyHeaders: false,
    // The account whose PIN is being checked: named in the body, or else the signed-in user
    keyGenerator: req => String(req.body.studentId ?? req.user.studentId).toUpperCase(),
    message: {
        success: false,
        message: 'Too many failed PIN attempts. Try again in 15 minutes.'
    }
});
