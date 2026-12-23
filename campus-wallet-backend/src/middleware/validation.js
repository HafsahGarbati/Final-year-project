const { body, param, query, validationResult } = require('express-validator');
const { MAX_WALLET_BALANCE, MIN_LOAD_AMOUNT, MAX_LOAD_AMOUNT } = require('../config/constants');

// Handle validation errors
exports.validate = (req, res, next) => {
    const errors = validationResult(req).array();
    if (errors.length > 0) {
        return res.status(400).json({
            success: false,
            message: errors[0].msg,
            errors: errors.map(err => ({
                field: err.path,
                message: err.msg
            }))
        });
    }
    next();
};

// Reusable field rules
const pinRule = (field) =>
    body(field).isString().matches(/^\d{4}$/).withMessage('PIN must be 4 digits');

const amountRule = (min, max) =>
    body('amount')
        .isFloat({ min, max })
        .withMessage(`Amount must be between ₦${min.toLocaleString()} and ₦${max.toLocaleString()}`)
        .bail()
        .isDecimal({ decimal_digits: '0,2' })
        .withMessage('Amount can have at most 2 decimal places')
        .toFloat();

const idText = (field, label) =>
    body(field).isString().trim().notEmpty().withMessage(`${label} is required`)
        .isLength({ max: 20 }).withMessage(`${label} is too long`);

const optionalText = (field, max) =>
    body(field).optional({ values: 'null' }).isString().trim().isLength({ max })
        .withMessage(`${field} must be text of at most ${max} characters`);

// Registration validation rules. Admin accounts can never be self-registered.
exports.registerRules = [
    idText('studentId', 'Student ID'),
    body('name').isString().trim().notEmpty().withMessage('Name is required').isLength({ max: 100 }).withMessage('Name is too long'),
    body('email').isEmail().withMessage('Valid email is required').isLength({ max: 100 }).withMessage('Email is too long').toLowerCase(),
    body('phone').isString().trim().notEmpty().withMessage('Phone is required').isLength({ max: 20 }).withMessage('Phone is too long'),
    pinRule('pin'),
    body('role').optional().isIn(['student', 'merchant']).withMessage('Role must be student or merchant'),
    body('businessName').if(body('role').equals('merchant'))
        .isString().trim().notEmpty().withMessage('Business name is required for merchants')
        .isLength({ max: 100 }).withMessage('Business name is too long'),
    optionalText('businessType', 50),
    optionalText('location', 200)
];

// Login validation rules
exports.loginRules = [
    idText('studentId', 'Student ID'),
    body('pin').isString().notEmpty().withMessage('PIN is required')
];

exports.changePinRules = [
    body('currentPin').isString().notEmpty().withMessage('Current PIN is required'),
    pinRule('newPin')
];

// Send money validation rules. The administrator's own limits are checked in the controller.
exports.sendMoneyRules = [
    idText('receiverStudentId', 'Receiver ID'),
    amountRule(0.01, MAX_WALLET_BALANCE),
    optionalText('description', 255)
];

exports.processPaymentRules = [
    idText('studentId', 'Student ID'),
    body('pin').isString().notEmpty().withMessage('The student must enter their PIN'),
    amountRule(0.01, MAX_WALLET_BALANCE),
    optionalText('description', 255)
];

// Load funds validation rules
exports.loadFundsRules = [
    amountRule(MIN_LOAD_AMOUNT, MAX_LOAD_AMOUNT)
];

exports.addFundsRules = [
    amountRule(MIN_LOAD_AMOUNT, MAX_LOAD_AMOUNT),
    body('reason').isString().trim().notEmpty().withMessage('A reason for the deposit is required')
        .isLength({ max: 255 }).withMessage('Reason is too long'),
    optionalText('receiptNumber', 50)
];

exports.userStatusRules = [
    body('status').isIn(['active', 'suspended', 'closed']).withMessage('Status must be active, suspended or closed')
];

exports.idParamRules = [
    param('id').isUUID().withMessage('Invalid ID')
];

exports.pageRules = [
    query('page').optional().isInt({ min: 1 }).withMessage('page must be a positive number'),
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be between 1 and 100')
];

exports.transactionFilterRules = [
    query('type').optional().isIn(['transfer', 'payment', 'load', 'refund']).withMessage('Invalid transaction type'),
    query('status').optional().isIn(['pending', 'completed', 'failed', 'reversed']).withMessage('Invalid transaction status')
];

exports.userFilterRules = [
    query('role').optional().isIn(['student', 'merchant', 'admin']).withMessage('Invalid role'),
    query('status').optional().isIn(['active', 'suspended', 'closed']).withMessage('Invalid status'),
    query('search').optional().isString().withMessage('Invalid search')
];

exports.searchRules = [
    query('search').optional().isString().isLength({ max: 100 }).withMessage('Invalid search')
];

exports.historyFilterRules = [
    query('direction').optional().isIn(['sent', 'received']).withMessage('direction must be sent or received')
];

exports.recipientRules = [
    query('q').isString().trim().isLength({ min: 2, max: 100 }).withMessage('Type at least 2 characters')
];

exports.salesRules = [
    query('period').optional().isIn(['today', 'week', 'month']).withMessage('period must be today, week or month')
];

const settingRule = (field, max) =>
    body(field).optional().isFloat({ min: 0, max }).withMessage(`${field} must be between 0 and ${max}`).toFloat();

exports.settingsRules = [
    settingRule('minTransaction', MAX_WALLET_BALANCE),
    settingRule('maxTransaction', MAX_WALLET_BALANCE),
    settingRule('defaultDailyLimit', MAX_WALLET_BALANCE),
    settingRule('merchantCommission', 100)
];
