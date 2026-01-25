const { User, Wallet, Transaction, Merchant } = require('../models');
const { Op } = require('sequelize');
const sequelize = require('../config/database');

/**
 * @route   GET /api/admin/users
 * @desc    Get all users
 * @access  Private (Admin only)
 */
exports.getAllUsers = async (req, res) => {
    try {
        const { role, status, search, page = 1, limit = 20 } = req.query;
        const offset = (parseInt(page) - 1) * parseInt(limit);

        const where = {};
        if (role) where.role = role;
        if (status) where.status = status;
        if (search) {
            where[Op.or] = [
                { name: { [Op.iLike]: `%${search}%` } },
                { studentId: { [Op.iLike]: `%${search}%` } },
                { email: { [Op.iLike]: `%${search}%` } }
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
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

/**
 * @route   GET /api/admin/users/:id
 * @desc    Get single user details
 * @access  Private (Admin only)
 */
exports.getUser = async (req, res) => {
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
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

/**
 * @route   PUT /api/admin/users/:id/status
 * @desc    Update user status (suspend/activate)
 * @access  Private (Admin only)
 */
exports.updateUserStatus = async (req, res) => {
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
            message: `User ${status === 'active' ? 'activated' : 'suspended'} successfully`,
            user: {
                id: user.id,
                studentId: user.studentId,
                name: user.name,
                status: user.status
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

/**
 * @route   POST /api/admin/users/:id/add-funds
 * @desc    Add funds to user wallet (Admin BUK-Coin disbursement)
 * @access  Private (Admin only)
 * 
 * This endpoint "mints" digital currency by verifying physical cash receipt
 * and crediting the corresponding amount to a student's wallet.
 * 
 * Security Features:
 * - Row-level locking prevents race conditions
 * - Role-based access (admin only via middleware)
 * - Full audit trail with receipt number and IP address
 * - Wallet status check prevents loading to frozen accounts
 */
exports.addFundsToUser = async (req, res) => {
    const t = await sequelize.transaction();

    try {
        const { amount, reason, receiptNumber } = req.body;
        const numAmount = parseFloat(amount);

        // Import constants for validation
        const { MIN_LOAD_AMOUNT, MAX_LOAD_AMOUNT } = require('../config/constants');
        const { generateTransactionRef } = require('../utils/helpers');

        // ===== VALIDATION =====

        // Validate amount is a valid number
        if (isNaN(numAmount) || numAmount <= 0) {
            await t.rollback();
            return res.status(400).json({
                success: false,
                message: 'Invalid amount specified'
            });
        }

        // Validate amount is within allowed limits
        if (numAmount < MIN_LOAD_AMOUNT || numAmount > MAX_LOAD_AMOUNT) {
            await t.rollback();
            return res.status(400).json({
                success: false,
                message: `Amount must be between ₦${MIN_LOAD_AMOUNT.toLocaleString()} and ₦${MAX_LOAD_AMOUNT.toLocaleString()}`
            });
        }

        // Validate reason is provided
        if (!reason || reason.trim().length === 0) {
            await t.rollback();
            return res.status(400).json({
                success: false,
                message: 'Reason for fund disbursement is required'
            });
        }

        // ===== FIND USER =====

        const user = await User.findByPk(req.params.id);
        if (!user) {
            await t.rollback();
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        // Prevent loading funds to admin accounts
        if (user.role === 'admin') {
            await t.rollback();
            return res.status(403).json({
                success: false,
                message: 'Cannot add funds to admin accounts'
            });
        }

        // ===== GET WALLET WITH ROW-LEVEL LOCK =====

        const wallet = await Wallet.findOne({
            where: { userId: user.id },
            transaction: t,
            lock: t.LOCK.UPDATE  // PostgreSQL FOR UPDATE lock
        });

        if (!wallet) {
            await t.rollback();
            return res.status(404).json({
                success: false,
                message: 'User wallet not found'
            });
        }

        // Check wallet status - prevent loading to frozen wallets
        if (wallet.status === 'frozen') {
            await t.rollback();
            return res.status(403).json({
                success: false,
                message: 'Cannot add funds to a frozen wallet'
            });
        }

        // ===== UPDATE WALLET BALANCE =====

        const previousBalance = parseFloat(wallet.balance);
        wallet.balance = previousBalance + numAmount;
        wallet.version = wallet.version + 1;  // Optimistic locking version increment
        await wallet.save({ transaction: t });

        // ===== CREATE AUDIT TRANSACTION RECORD =====

        // Get admin's IP address for audit trail
        const ipAddress = req.headers['x-forwarded-for'] ||
            req.connection?.remoteAddress ||
            req.socket?.remoteAddress ||
            'unknown';

        const transactionRef = generateTransactionRef();

        await Transaction.create({
            transactionRef,
            senderId: req.user.id,
            senderName: `Admin: ${req.user.name}`,
            receiverId: user.id,
            receiverName: user.name,
            amount: numAmount,
            fee: 0,
            type: 'load',
            status: 'completed',
            description: reason.trim(),
            category: 'Admin Disbursement',
            metadata: {
                receiptNumber: receiptNumber || null,
                adminId: req.user.id,
                adminStudentId: req.user.studentId,
                adminName: req.user.name,
                ipAddress: ipAddress,
                previousBalance: previousBalance,
                newBalance: parseFloat(wallet.balance),
                disbursementTimestamp: new Date().toISOString()
            },
            completedAt: new Date()
        }, { transaction: t });

        // ===== COMMIT TRANSACTION =====

        await t.commit();

        // Return success response
        res.json({
            success: true,
            message: `Successfully disbursed ₦${numAmount.toLocaleString()} to ${user.name}`,
            disbursement: {
                transactionRef,
                recipientId: user.studentId,
                recipientName: user.name,
                amount: numAmount,
                previousBalance: previousBalance,
                newBalance: parseFloat(wallet.balance),
                receiptNumber: receiptNumber || null,
                timestamp: new Date().toISOString()
            }
        });
    } catch (error) {
        await t.rollback();
        console.error('Admin fund disbursement error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to disburse funds. Please try again.'
        });
    }
};

/**
 * @route   GET /api/admin/transactions
 * @desc    Get all transactions
 * @access  Private (Admin only)
 */
exports.getAllTransactions = async (req, res) => {
    try {
        const { type, status, page = 1, limit = 20 } = req.query;
        const offset = (parseInt(page) - 1) * parseInt(limit);

        const where = {};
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
                totalItems: count
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

/**
 * @route   GET /api/admin/stats
 * @desc    Get system statistics
 * @access  Private (Admin only)
 */
exports.getSystemStats = async (req, res) => {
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

        // System balance
        const totalSystemBalance = await Wallet.sum('balance') || 0;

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
                systemBalance: parseFloat(totalSystemBalance)
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};
