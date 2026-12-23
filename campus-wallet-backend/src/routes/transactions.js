const express = require('express');
const {
    sendMoney,
    getTransactionHistory,
    getTransaction,
    getRecentTransactions,
    findRecipients
} = require('../controllers/transactionController');
const { protect } = require('../middleware/auth');
const { sendMoneyRules, idParamRules, pageRules, transactionFilterRules, historyFilterRules, searchRules, recipientRules, validate } = require('../middleware/validation');

const router = express.Router();

// All routes require authentication
router.use(protect);

router.post('/send', sendMoneyRules, validate, sendMoney);
router.get('/history', pageRules, transactionFilterRules, historyFilterRules, searchRules, validate, getTransactionHistory);
router.get('/recipients', recipientRules, validate, findRecipients);
router.get('/recent', getRecentTransactions);
router.get('/:id', idParamRules, validate, getTransaction);

module.exports = router;
