const { User, Wallet, Transaction, Merchant, Setting, PlatformAccount } = require('../models');
const { Op } = require('sequelize');
const sequelize = require('../config/database');
const AppError = require('../utils/AppError');
const { lockWallets } = require('../utils/walletLock');
const { containsPattern, generateTransactionRef, roundMoney } = require('../utils/helpers');
const { matchesSearch } = require('./transactionController');
const { MAX_WALLET_BALANCE } = require('../config/constants');

/**
 * @route   GET /api/admin/users
 * @desc    Get all users
 * @access  Private (Admin only)
 */
exports.getAllUsers = async (req, res, next) => {
    try {
        const { role, status, search, page = 1, limit = 20 } = req.query;
        const offset = (parseInt(page) - 1) * parseInt(limit);

        const where = {};
        if (role) where.role = role;
        if (status) where.status = status;
        if (search) {
            const pattern = { [Op.iLike]: containsPattern(search) };
            where[Op.or] = [
                { name: pattern },
                { studentId: pattern },
                { email: pattern }
            ];
        }

        const { rows: users, count } = await User.findAndCountAll({
            where,
            attributes: { exclude: ['pin'] },
            include: [{ model: Wallet, as: 'wallet' }],
            limit: parseInt(limit),
            offset,
            order: [['createdAt', 'DESC']]
        });

        res.json({
            success: true,
            users,
            pagination: {
                currentPage: parseInt(page),
                totalPages: Math.ceil(count / parseInt(limit)),
                totalItems: count
            }
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @route   GET /api/admin/users/:id
 * @desc    Get single user details
 * @access  Private (Admin only)
 */
exports.getUser = async (req, res, next) => {
    try {
        const user = await User.findByPk(req.params.id, {
            attributes: { exclude: ['pin'] },
            include: [
                { model: Wallet, as: 'wallet' },
                { model: Merchant, as: 'merchantProfile' }
            ]
        });

        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        // Get recent transactions
        const transactions = await Transaction.findAll({
            where: {
                [Op.or]: [
                    { senderId: user.id },
                    { receiverId: user.id }
                ]
            },
            limit: 10,
            order: [['createdAt', 'DESC']]
        });

        res.json({
            success: true,
            user,
            recentTransactions: transactions
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @route   PUT /api/admin/users/:id/status
 * @desc    Update user status (suspend/activate)
 * @access  Private (Admin only)
 */
exports.updateUserStatus = async (req, res, next) => {
    try {
        const { status } = req.body;
        const user = await User.findByPk(req.params.id);

        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        if (user.role === 'admin') {
            return res.status(403).json({
                success: false,
                message: 'Cannot modify admin accounts'
            });
        }

        user.status = status;
        await user.save();

        res.json({
            success: true,
            message: `User ${status === 'active' ? 'activated' : status} successfully`,
            user: {
                id: user.id,
                studentId: user.studentId,
                name: user.name,
                status: user.status
            }
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @route   POST /api/admin/users/:id/add-funds
 * @desc    Add funds to user wallet (admin credit)
 * @access  Private (Admin only)
 */
exports.addFundsToUser = async (req, res, next) => {
    try {
        const { amount, reason, receiptNumber } = req.body;

        const user = await User.findByPk(req.params.id);
        if (!user) throw new AppError(404, 'User not found');
        if (user.role === 'admin') throw new AppError(403, 'Cannot add funds to admin accounts');

        const newBalance = await sequelize.transaction(async (t) => {
            const [wallet] = await lockWallets([user.id], t);

            if (wallet.status === 'frozen') throw new AppError(403, 'Cannot add funds to a frozen wallet');

            const previousBalance = parseFloat(wallet.balance);
            wallet.balance = roundMoney(previousBalance + amount);
            if (wallet.balance > MAX_WALLET_BALANCE) {
                throw new AppError(400, 'This would exceed the maximum wallet balance');
            }
            await wallet.save({ transaction: t });

            await Transaction.create({
                transactionRef: generateTransactionRef(),
                senderId: req.user.id,
                senderName: 'Admin Credit',
                receiverId: user.id,
                receiverName: user.name,
                amount,
                fee: 0,
                type: 'load',
                status: 'completed',
                description: reason,
                category: 'Admin',
                // Audit trail. The recipient can see this too.
                metadata: {
                    receiptNumber: receiptNumber || null,
                    adminStudentId: req.user.studentId,
                    adminName: req.user.name,
                    previousBalance,
                    newBalance: wallet.balance
                },
                completedAt: new Date()
            }, { transaction: t });

            return parseFloat(wallet.balance);
        });

        res.json({
            success: true,
            message: 'Funds added successfully',
            newBalance
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @route   GET /api/admin/transactions
 * @desc    Get all transactions
 * @access  Private (Admin only)
 */
exports.getAllTransactions = async (req, res, next) => {
    try {
        const { type, status, search, page = 1, limit = 20 } = req.query;
        const offset = (parseInt(page) - 1) * parseInt(limit);

        const where = {};
        if (type) where.type = type;
        if (status) where.status = status;

        if (search) Object.assign(where, matchesSearch(search));

        const countWithStatus = (value) =>
            Transaction.count({ where: { [Op.and]: [where, { status: value }] } });

        const { rows: transactions, count } = await Transaction.findAndCountAll({
            where,
            limit: parseInt(limit),
            offset,
            order: [['createdAt', 'DESC']]
        });

        res.json({
            success: true,
            transactions,
            summary: {
                volume: Number(await Transaction.sum('amount', { where: { [Op.and]: [where, { status: 'completed' }] } })) || 0,
                completed: await countWithStatus('completed'),
                pending: await countWithStatus('pending'),
                failed: await countWithStatus('failed')
            },
            pagination: {
                currentPage: parseInt(page),
                totalPages: Math.ceil(count / parseInt(limit)),
                totalItems: count
            }
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @route   GET /api/admin/stats
 * @desc    Get system statistics
 * @access  Private (Admin only)
 */
exports.getSystemStats = async (req, res, next) => {
    try {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        // User counts
        const totalUsers = await User.count();
        const totalStudents = await User.count({ where: { role: 'student' } });
        const totalMerchants = await User.count({ where: { role: 'merchant' } });
        const activeUsers = await User.count({ where: { status: 'active' } });
        const suspendedUsers = await User.count({ where: { status: 'suspended' } });

        // Transaction counts
        const totalTransactions = await Transaction.count();
        const todayTransactions = await Transaction.count({
            where: { createdAt: { [Op.gte]: today } }
        });
        const todayVolume = await Transaction.sum('amount', {
            where: { createdAt: { [Op.gte]: today }, status: 'completed' }
        }) || 0;

        // All the money in the system: user wallets plus the fees collected
        const feesCollected = await PlatformAccount.currentBalance();
        const systemBalance = roundMoney(Number(await Wallet.sum('balance') || 0) + feesCollected);

        res.json({
            success: true,
            stats: {
                users: {
                    total: totalUsers,
                    students: totalStudents,
                    merchants: totalMerchants,
                    active: activeUsers,
                    suspended: suspendedUsers
                },
                transactions: {
                    total: totalTransactions,
                    today: todayTransactions,
                    todayVolume: parseFloat(todayVolume)
                },
                feesCollected,
                systemBalance
            }
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @route   GET /api/admin/settings
 * @desc    Get system settings
 * @access  Private (Admin only)
 */
exports.getSettings = async (req, res, next) => {
    try {
        res.json({ success: true, settings: (await Setting.current()).toPublic() });
    } catch (error) {
        next(error);
    }
};

/**
 * @route   PUT /api/admin/settings
 * @desc    Change one or more system settings
 * @access  Private (Admin only)
 */
exports.updateSettings = async (req, res, next) => {
    try {
        const settings = await Setting.current();
        settings.set(req.body, { fields: Object.keys(settings.toPublic()) });
        if (settings.minTransaction > settings.maxTransaction) {
            throw new AppError(400, 'The minimum transaction cannot be above the maximum');
        }
        await settings.save();

        res.json({ success: true, settings: settings.toPublic() });
    } catch (error) {
        next(error);
    }
};
