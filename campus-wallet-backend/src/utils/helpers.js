const { FREE_DAILY_TRANSACTIONS, TRANSACTION_FEE } = require('../config/constants');

/**
 * Generate unique transaction reference
 */
exports.generateTransactionRef = () => {
    const timestamp = Date.now().toString(36).toUpperCase();
    const random = Math.random().toString(36).substring(2, 8).toUpperCase();
    return `REF-${timestamp}-${random}`;
};

/**
 * Format currency for display
 */
exports.formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-NG', {
        style: 'currency',
        currency: 'NGN',
        minimumFractionDigits: 0
    }).format(amount);
};

/**
 * Round to 2 decimal places (kobo), to match the DECIMAL(10, 2) columns
 */
exports.roundMoney = (amount) => Math.round((amount + Number.EPSILON) * 100) / 100;

/**
 * Pattern for a case-insensitive "contains" search, with % and _ taken literally
 */
exports.containsPattern = (text) => `%${text.replace(/[\\%_]/g, '\\$&')}%`;

/**
 * Get today's date range (start and end)
 */
exports.getTodayRange = () => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    return { start, end };
};

/**
 * Calculate transaction fee
 */
exports.calculateFee = (dailyTransactionCount) =>
    dailyTransactionCount < FREE_DAILY_TRANSACTIONS ? 0 : TRANSACTION_FEE;

/**
 * Sanitize user object (remove sensitive fields)
 */
exports.sanitizeUser = (user) => {
    const { pin, ...sanitized } = user.toJSON ? user.toJSON() : user;
    return sanitized;
};
