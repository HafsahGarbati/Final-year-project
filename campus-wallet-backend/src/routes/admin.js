const express = require('express');
const {
    getAllUsers,
    getUser,
    updateUserStatus,
    addFundsToUser,
    getAllTransactions,
    getSystemStats,
    getSettings,
    updateSettings
} = require('../controllers/adminController');
const { protect, authorize } = require('../middleware/auth');
const {
    addFundsRules,
    userStatusRules,
    idParamRules,
    pageRules,
    transactionFilterRules,
    userFilterRules,
    searchRules,
    settingsRules,
    validate
} = require('../middleware/validation');

const router = express.Router();

// All routes require authentication and admin role
router.use(protect);
router.use(authorize('admin'));

// User management
router.get('/users', pageRules, userFilterRules, validate, getAllUsers);
router.get('/users/:id', idParamRules, validate, getUser);
router.put('/users/:id/status', idParamRules, userStatusRules, validate, updateUserStatus);
router.post('/users/:id/add-funds', idParamRules, addFundsRules, validate, addFundsToUser);

// Transactions
router.get('/transactions', pageRules, transactionFilterRules, searchRules, validate, getAllTransactions);

// Statistics
router.get('/stats', getSystemStats);

// Settings
router.get('/settings', getSettings);
router.put('/settings', settingsRules, validate, updateSettings);

module.exports = router;
