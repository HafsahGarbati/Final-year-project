const express = require('express');
const {
    sendMoney,
    getTransactionHistory,
    getTransaction,
    getRecentTransactions
} = require('../controllers/transactionController');
const { protect } = require('../middleware/auth');
const { sendMoneyRules, idParamRules, pageRules, transactionFilterRules, validate } = require('../middleware/validation');

const router = express.Router();

// All routes require authentication
router.use(protect);

router.post('/send', sendMoneyRules, validate, sendMoney);
router.get('/history', pageRules, transactionFilterRules, validate, getTransactionHistory);
router.get('/recent', getRecentTransactions);
router.get('/:id', idParamRules, validate, getTransaction);

module.exports = router;
