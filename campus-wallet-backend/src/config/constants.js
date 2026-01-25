module.exports = {
    // Transaction limits
    MIN_TRANSACTION_AMOUNT: 10,
    MAX_TRANSACTION_AMOUNT: 50000,
    DEFAULT_DAILY_LIMIT: 50000,

    // Admin Fund Loading limits (BUK-Coin minting)
    MIN_LOAD_AMOUNT: 100,       // Minimum cash deposit
    MAX_LOAD_AMOUNT: 500000,    // Maximum single deposit

    // Fees
    FREE_DAILY_TRANSACTIONS: 5,
    TRANSACTION_FEE: 5,

    // System
    SYSTEM_USER_ID: 'SYSTEM',

    // Roles
    ROLES: {
        STUDENT: 'student',
        MERCHANT: 'merchant',
        ADMIN: 'admin'
    },

    // Status
    STATUS: {
        ACTIVE: 'active',
        SUSPENDED: 'suspended',
        CLOSED: 'closed'
    },

    // Transaction types
    TRANSACTION_TYPES: {
        TRANSFER: 'transfer',
        PAYMENT: 'payment',
        LOAD: 'load',
        REFUND: 'refund'
    },

    // Transaction status
    TRANSACTION_STATUS: {
        PENDING: 'pending',
        COMPLETED: 'completed',
        FAILED: 'failed',
        REVERSED: 'reversed'
    }
};
