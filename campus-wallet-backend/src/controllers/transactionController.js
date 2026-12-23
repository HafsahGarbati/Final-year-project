const { Transaction, User } = require('../models');
const sequelize = require('../config/database');
const { Op } = require('sequelize');
const AppError = require('../utils/AppError');
const { lockWallets } = require('../utils/walletLock');
const { assertWithinDailyLimit, countSpendsToday } = require('../utils/spending');
const { generateTransactionRef, calculateFee, roundMoney } = require('../utils/helpers');

/**
 * @route   POST /api/transactions/send
 * @desc    Send money to another user
 * @access  Private
 */
exports.sendMoney = async (req, res, next) => {
    try {
        const { receiverStudentId, amount, description } = req.body;

        // Find receiver
        const receiver = await User.findOne({
            where: { studentId: receiverStudentId.toUpperCase() }
        });
        if (!receiver) throw new AppError(404, 'Receiver not found');
        if (receiver.id === req.user.id) throw new AppError(400, 'Cannot send money to yourself');
        if (receiver.status !== 'active') throw new AppError(400, 'Receiver account is not active');
        if (receiver.role === 'admin') throw new AppError(400, 'Cannot send money to an administrator');

        // Any throw in here rolls everything back and releases the connection.
        // Every query must get `transaction: t`, or it would wait for a second one.
        const { transaction, newBalance } = await sequelize.transaction(async (t) => {
            const [senderWallet, receiverWallet] = await lockWallets([req.user.id, receiver.id], t);

            if (senderWallet.status === 'frozen') throw new AppError(403, 'Your wallet is frozen');
            if (receiverWallet.status === 'frozen') throw new AppError(400, 'Receiver wallet is frozen');

            if (parseFloat(senderWallet.balance) < amount) {
                throw new AppError(400, 'Insufficient balance');
            }

            // The sender's row is locked, so concurrent sends can't slip past these checks
            await assertWithinDailyLimit(req.user, amount, t);

            const fee = calculateFee(await countSpendsToday(req.user.id, t));
            const totalDeduction = roundMoney(amount + fee);
            if (parseFloat(senderWallet.balance) < totalDeduction) {
                throw new AppError(400, 'Insufficient balance (including fee)');
            }

            // Process transaction
            senderWallet.balance = roundMoney(parseFloat(senderWallet.balance) - totalDeduction);
            receiverWallet.balance = roundMoney(parseFloat(receiverWallet.balance) + amount);
            await senderWallet.save({ transaction: t });
            await receiverWallet.save({ transaction: t });

            const isPayment = receiver.role === 'merchant';
            const created = await Transaction.create({
                transactionRef: generateTransactionRef(),
                senderId: req.user.id,
                senderName: req.user.name,
                receiverId: receiver.id,
                receiverName: receiver.name,
                amount,
                fee,
                type: isPayment ? 'payment' : 'transfer',
                status: 'completed',
                description: description || 'Money transfer',
                category: isPayment ? 'Payment' : 'Transfer',
                metadata: { feePaidBy: 'sender' },
                completedAt: new Date()
            }, { transaction: t });

            return { transaction: created, newBalance: parseFloat(senderWallet.balance) };
        });

        res.json({
            success: true,
            message: 'Transfer successful',
            transaction: {
                id: transaction.id,
                ref: transaction.transactionRef,
                amount,
                fee: parseFloat(transaction.fee),
                receiverName: receiver.name,
                receiverId: receiver.studentId,
                newBalance,
                timestamp: transaction.completedAt
            }
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @route   GET /api/transactions/history
 * @desc    Get transaction history
 * @access  Private
 */
exports.getTransactionHistory = async (req, res, next) => {
    try {
        const { page = 1, limit = 10, type, status } = req.query;
        const offset = (parseInt(page) - 1) * parseInt(limit);

        const where = {
            [Op.or]: [
                { senderId: req.user.id },
                { receiverId: req.user.id }
            ]
        };

        if (type) where.type = type;
        if (status) where.status = status;

        const { rows: transactions, count } = await Transaction.findAndCountAll({
            where,
            limit: parseInt(limit),
            offset,
            order: [['createdAt', 'DESC']]
        });

        res.json({
            success: true,
            transactions,
            pagination: {
                currentPage: parseInt(page),
                totalPages: Math.ceil(count / parseInt(limit)),
                totalItems: count,
                itemsPerPage: parseInt(limit)
            }
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @route   GET /api/transactions/:id
 * @desc    Get single transaction
 * @access  Private
 */
exports.getTransaction = async (req, res, next) => {
    try {
        const transaction = await Transaction.findOne({
            where: {
                id: req.params.id,
                [Op.or]: [
                    { senderId: req.user.id },
                    { receiverId: req.user.id }
                ]
            }
        });

        if (!transaction) {
            return res.status(404).json({
                success: false,
                message: 'Transaction not found'
            });
        }

        res.json({
            success: true,
            transaction
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @route   GET /api/transactions/recent
 * @desc    Get recent transactions (last 5)
 * @access  Private
 */
exports.getRecentTransactions = async (req, res, next) => {
    try {
        const transactions = await Transaction.findAll({
            where: {
                [Op.or]: [
                    { senderId: req.user.id },
                    { receiverId: req.user.id }
                ]
            },
            limit: 5,
            order: [['createdAt', 'DESC']]
        });

        res.json({
            success: true,
            transactions
        });
    } catch (error) {
        next(error);
    }
};
