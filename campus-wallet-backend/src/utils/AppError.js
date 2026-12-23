/**
 * An expected failure with an HTTP status, whose message is safe to show the client.
 * Thrown inside a managed sequelize transaction, it also rolls that transaction back.
 */
class AppError extends Error {
    constructor(statusCode, message) {
        super(message);
        this.name = 'AppError';
        this.statusCode = statusCode;
    }
}

module.exports = AppError;
