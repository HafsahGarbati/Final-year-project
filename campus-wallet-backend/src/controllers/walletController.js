const { Op } = require('sequelize');
const { Wallet, Transaction } = require('../models');
const sequelize = require('../config/database');
const { MAX_WALLET_BALANCE } = require('../config/constants');
const AppError = require('../utils/AppError');
const { lockWallets } = require('../utils/walletLock');
const { getSpentToday, countSpendsToday } = require('../utils/spending');
const { generateTransactionRef, getTodayRange, calculateFee, roundMoney } = require('../utils/helpers');

/**
 * @route   GET /api/wallet/balance
 * @desc    Get wallet balance
 * @access  Private
 */
exports.getBalance = async (req, res, next) => {
    try {
        const wallet = await Wallet.findOne({ where: { userId: req.user.id } });

        if (!wallet) {
            return res.status(404).json({
                success: false,
                message: 'Wallet not found'
            });
        }

        res.json({
            success: true,
            balance: parseFloat(wallet.balance),
            currency: wallet.currency,
            status: wallet.status
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @route   POST /api/wallet/load
 * @desc    Load funds into wallet (simulate top-up)
 * @access  Private
 */
exports.loadFunds = async (req, res, next) => {
    try {
        // This credits real balances without taking any payment, so it is opt-in
        if (process.env.ALLOW_SELF_TOPUP !== 'true') {
            throw new AppError(403, 'Self top-up is disabled. Ask an administrator to add funds.');
        }

        const { amount } = req.body;
        const transactionRef = generateTransactionRef();

        const newBalance = await sequelize.transaction(async (t) => {
            const [wallet] = await lockWallets([req.user.id], t);
            if (wallet.status === 'frozen') throw new AppError(403, 'Wallet is frozen');

            wallet.balance = roundMoney(parseFloat(wallet.balance) + amount);
            if (wallet.balance > MAX_WALLET_BALANCE) {
                throw new AppError(400, 'This would exceed the maximum wallet balance');
            }
            await wallet.save({ transaction: t });

            await Transaction.create({
                transactionRef,
                senderId: req.user.id,
                senderName: 'System',
                receiverId: req.user.id,
                receiverName: req.user.name,
                amount,
                fee: 0,
                type: 'load',
                status: 'completed',
                description: 'Wallet top-up',
                category: 'Deposit',
                completedAt: new Date()
            }, { transaction: t });

            return parseFloat(wallet.balance);
        });

        res.json({
            success: true,
            message: 'Funds loaded successfully',
            newBalance,
            transactionRef
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @route   GET /api/wallet/summary
 * @desc    Get wallet summary with recent activity
 * @access  Private
 */
exports.getWalletSummary = async (req, res, next) => {
    try {
        const wallet = await Wallet.findOne({ where: { userId: req.user.id } });

        if (!wallet) throw new AppError(404, 'Wallet not found');

        // Get today's spending
        const { start: today } = getTodayRange();
        const todaySpent = await getSpentToday(req.user.id);

        // Get this month's stats
        const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);

        const monthSent = await Transaction.sum('amount', {
            where: {
                senderId: req.user.id,
                type: { [Op.in]: ['transfer', 'payment'] },
                status: 'completed',
                createdAt: { [Op.gte]: monthStart }
            }
        }) || 0;

        const monthReceived = await Transaction.sum('amount', {
            where: {
                receiverId: req.user.id,
                type: { [Op.in]: ['transfer', 'payment'] },
                status: 'completed',
                createdAt: { [Op.gte]: monthStart }
            }
        }) || 0;

        res.json({
            success: true,
            summary: {
                balance: parseFloat(wallet.balance),
                currency: wallet.currency,
                dailyLimit: parseFloat(req.user.dailyLimit),
                dailySpent: todaySpent,
                dailyRemaining: Math.max(0, roundMoney(parseFloat(req.user.dailyLimit) - todaySpent)),
                monthSent: parseFloat(monthSent),
                monthReceived: parseFloat(monthReceived),
                nextTransferFee: calculateFee(await countSpendsToday(req.user.id)),
                selfTopUpEnabled: process.env.ALLOW_SELF_TOPUP === 'true'
            }
        });
    } catch (error) {
        next(error);
    }
};
