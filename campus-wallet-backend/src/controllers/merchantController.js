const { Transaction, User, Merchant, PlatformAccount } = require('../models');
const sequelize = require('../config/database');
const { Op } = require('sequelize');
const AppError = require('../utils/AppError');
const { lockWallets } = require('../utils/walletLock');
const { assertAllowedAmount, assertWithinDailyLimit } = require('../utils/spending');
const { generateTransactionRef, roundMoney } = require('../utils/helpers');

/**
 * @route   POST /api/merchants/process-payment
 * @desc    Process payment from student (merchant initiated, approved with the student's PIN)
 * @access  Private (Merchant only)
 */
exports.processPayment = async (req, res, next) => {
    try {
        const { studentId, pin, amount, description } = req.body;

        await assertAllowedAmount(amount);

        // Find student
        const student = await User.findOne({
            where: { studentId: studentId.toUpperCase(), role: 'student' }
        });
        if (!student) throw new AppError(404, 'Student not found');
        if (student.status !== 'active') throw new AppError(400, 'Student account is not active');

        // The student approves the charge with their PIN. 400, not 401: the merchant's session is fine.
        if (!await student.comparePin(pin)) {
            res.locals.wrongPin = true;
            throw new AppError(400, 'Incorrect student PIN');
        }

        // Get merchant profile for commission
        const merchantProfile = await Merchant.findOne({ where: { userId: req.user.id } });
        const commissionRate = parseFloat(merchantProfile?.commissionRate ?? 1.5);
        const commission = roundMoney((commissionRate / 100) * amount);
        const netAmount = roundMoney(amount - commission);

        const transaction = await sequelize.transaction(async (t) => {
            const [studentWallet, merchantWallet] = await lockWallets([student.id, req.user.id], t);

            if (studentWallet.status === 'frozen') throw new AppError(403, 'Student wallet is frozen');
            if (merchantWallet.status === 'frozen') throw new AppError(403, 'Your wallet is frozen');

            if (parseFloat(studentWallet.balance) < amount) {
                throw new AppError(400, 'Student has insufficient balance');
            }
            await assertWithinDailyLimit(student, amount, t);

            // Process payment
            studentWallet.balance = roundMoney(parseFloat(studentWallet.balance) - amount);
            merchantWallet.balance = roundMoney(parseFloat(merchantWallet.balance) + netAmount);
            await studentWallet.save({ transaction: t });
            await merchantWallet.save({ transaction: t });
            await PlatformAccount.credit(commission, t);

            return Transaction.create({
                transactionRef: generateTransactionRef(),
                senderId: student.id,
                senderName: student.name,
                receiverId: req.user.id,
                receiverName: req.user.name,
                amount,
                fee: commission,
                type: 'payment',
                status: 'completed',
                description: description || 'Merchant payment',
                category: merchantProfile?.businessType || 'Payment',
                metadata: { feePaidBy: 'merchant' },
                completedAt: new Date()
            }, { transaction: t });
        });

        res.json({
            success: true,
            message: 'Payment processed successfully',
            transaction: {
                ref: transaction.transactionRef,
                amount,
                fee: commission,
                netAmount,
                studentName: student.name,
                timestamp: transaction.completedAt
            }
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @route   GET /api/merchants/students/:studentId
 * @desc    Look up a student before charging them (never reveals their balance)
 * @access  Private (Merchant only)
 */
exports.findStudent = async (req, res, next) => {
    try {
        const student = await User.findOne({
            attributes: ['studentId', 'name', 'status'],
            where: { studentId: req.params.studentId.toUpperCase(), role: 'student' }
        });
        if (!student) throw new AppError(404, 'Student not found');
        if (student.status !== 'active') throw new AppError(400, 'Student account is not active');

        res.json({ success: true, student: { studentId: student.studentId, name: student.name } });
    } catch (error) {
        next(error);
    }
};

/**
 * @route   GET /api/merchants/sales
 * @desc    Get merchant sales data
 * @access  Private (Merchant only)
 */
exports.getSales = async (req, res, next) => {
    try {
        const { period = 'today' } = req.query;

        let startDate;
        const endDate = new Date();

        switch (period) {
            case 'today':
                startDate = new Date();
                startDate.setHours(0, 0, 0, 0);
                break;
            case 'week':
                startDate = new Date();
                startDate.setDate(startDate.getDate() - 7);
                break;
            case 'month':
                startDate = new Date();
                startDate.setDate(1);
                startDate.setHours(0, 0, 0, 0);
                break;
            default:
                startDate = new Date();
                startDate.setHours(0, 0, 0, 0);
        }

        const sales = await Transaction.findAll({
            where: {
                receiverId: req.user.id,
                type: 'payment',
                status: 'completed',
                createdAt: { [Op.between]: [startDate, endDate] }
            },
            include: [{ model: User, as: 'sender', attributes: ['studentId'] }],
            order: [['createdAt', 'DESC']]
        });

        const totalSales = sales.reduce((sum, tx) => sum + parseFloat(tx.amount), 0);
        // Transfer fees are paid by the sender on top of the amount, so they don't reduce revenue
        const totalFees = roundMoney(sales
            .filter(tx => tx.metadata?.feePaidBy !== 'sender')
            .reduce((sum, tx) => sum + parseFloat(tx.fee), 0));
        const netRevenue = roundMoney(totalSales - totalFees);

        res.json({
            success: true,
            period,
            sales: {
                transactions: sales,
                totalSales,
                totalFees,
                netRevenue,
                transactionCount: sales.length
            }
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @route   GET /api/merchants/stats
 * @desc    Get merchant dashboard stats
 * @access  Private (Merchant only)
 */
exports.getStats = async (req, res, next) => {
    try {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const weekStart = new Date();
        weekStart.setDate(weekStart.getDate() - 7);

        const monthStart = new Date();
        monthStart.setDate(1);
        monthStart.setHours(0, 0, 0, 0);

        // Today's sales
        const todaySales = await Transaction.findAll({
            where: {
                receiverId: req.user.id,
                type: 'payment',
                status: 'completed',
                createdAt: { [Op.gte]: today }
            }
        });

        // Week sales
        const weekSales = await Transaction.findAll({
            where: {
                receiverId: req.user.id,
                type: 'payment',
                status: 'completed',
                createdAt: { [Op.gte]: weekStart }
            }
        });

        // Month sales
        const monthSales = await Transaction.findAll({
            where: {
                receiverId: req.user.id,
                type: 'payment',
                status: 'completed',
                createdAt: { [Op.gte]: monthStart }
            }
        });

        res.json({
            success: true,
            stats: {
                today: {
                    total: todaySales.reduce((s, t) => s + parseFloat(t.amount), 0),
                    count: todaySales.length
                },
                week: {
                    total: weekSales.reduce((s, t) => s + parseFloat(t.amount), 0),
                    count: weekSales.length
                },
                month: {
                    total: monthSales.reduce((s, t) => s + parseFloat(t.amount), 0),
                    count: monthSales.length
                }
            }
        });
    } catch (error) {
        next(error);
    }
};
