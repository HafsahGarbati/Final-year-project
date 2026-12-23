const { Op } = require('sequelize');
const { Setting, Transaction } = require('../models');
const AppError = require('./AppError');
const { getTodayRange, roundMoney } = require('./helpers');

const spentToday = (userId) => ({
    senderId: userId,
    type: { [Op.in]: ['transfer', 'payment'] },
    status: 'completed',
    createdAt: { [Op.gte]: getTodayRange().start }
});

exports.getSpentToday = async (userId, t) =>
    Number(await Transaction.sum('amount', { where: spentToday(userId), transaction: t })) || 0;

exports.countSpendsToday = (userId, t) =>
    Transaction.count({ where: spentToday(userId), transaction: t });

/** Throws if `amount` is outside the limits set by the administrator. */
exports.assertAllowedAmount = async (amount) => {
    const { minTransaction, maxTransaction } = await Setting.current();
    if (amount < minTransaction || amount > maxTransaction) {
        throw new AppError(400, `Amount must be between ₦${minTransaction.toLocaleString()} and ₦${maxTransaction.toLocaleString()}`);
    }
};

/** Throws if `amount` would push the user over their daily limit. */
exports.assertWithinDailyLimit = async (user, amount, t) => {
    const total = roundMoney(await exports.getSpentToday(user.id, t) + amount);
    if (total > parseFloat(user.dailyLimit)) {
        throw new AppError(400, 'Daily limit would be exceeded');
    }
};
