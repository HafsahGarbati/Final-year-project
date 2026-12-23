/**
 * Global error handler middleware
 */
const errorHandler = (err, req, res, next) => {
    // Expected failures carry a message meant for the client
    if (err.name === 'AppError') {
        return res.status(err.statusCode).json({
            success: false,
            message: err.message
        });
    }

    // Malformed or oversized request bodies
    if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') {
        return res.status(err.statusCode).json({
            success: false,
            message: 'Invalid request body'
        });
    }

    console.error('Error:', err.stack);

    // Sequelize validation error
    if (err.name === 'SequelizeValidationError') {
        const messages = err.errors.map(e => e.message);
        return res.status(400).json({
            success: false,
            message: 'Validation error',
            errors: messages
        });
    }

    // Sequelize unique constraint error
    if (err.name === 'SequelizeUniqueConstraintError') {
        return res.status(400).json({
            success: false,
            message: 'Duplicate entry - this record already exists'
        });
    }

    // JWT errors
    if (err.name === 'JsonWebTokenError') {
        return res.status(401).json({
            success: false,
            message: 'Invalid token'
        });
    }

    if (err.name === 'TokenExpiredError') {
        return res.status(401).json({
            success: false,
            message: 'Token expired'
        });
    }

    // Anything else is unexpected: log it, but don't leak SQL or internals
    res.status(500).json({
        success: false,
        message: 'Internal server error'
    });
};

module.exports = errorHandler;
