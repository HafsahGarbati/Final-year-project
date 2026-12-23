const jwt = require('jsonwebtoken');
const { User, Wallet, Merchant, Setting } = require('../models');
const sequelize = require('../config/database');
const AppError = require('../utils/AppError');
const { sanitizeUser } = require('../utils/helpers');

const signToken = (user) => jwt.sign({ id: user.id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE || '1d'
});

/**
 * @route   POST /api/auth/register
 * @desc    Register a new user
 * @access  Public
 */
exports.register = async (req, res, next) => {
    try {
        const { name, email, phone, pin, role = 'student' } = req.body;
        const studentId = req.body.studentId.toUpperCase();

        // Check if user exists
        const existingUser = await User.findOne({ where: { studentId } });
        if (existingUser) throw new AppError(400, 'User with this ID already exists');

        const existingEmail = await User.findOne({ where: { email } });
        if (existingEmail) throw new AppError(400, 'Email already registered');

        const settings = await Setting.current();

        // Merchants can charge students, so they stay suspended until an admin activates them
        const needsApproval = role === 'merchant';

        // User, wallet and merchant profile are created together or not at all
        const user = await sequelize.transaction(async (t) => {
            const created = await User.create({
                studentId,
                name,
                email,
                phone,
                pin,
                role,
                dailyLimit: settings.defaultDailyLimit,
                status: needsApproval ? 'suspended' : 'active'
            }, { transaction: t });

            await Wallet.create({ userId: created.id, balance: 0 }, { transaction: t });

            if (role === 'merchant') {
                await Merchant.create({
                    userId: created.id,
                    businessName: req.body.businessName,
                    businessType: req.body.businessType,
                    location: req.body.location,
                    commissionRate: settings.merchantCommission
                }, { transaction: t });
            }

            return created;
        });

        res.status(201).json({
            success: true,
            message: needsApproval
                ? 'Registration received. An administrator must activate this merchant account.'
                : 'Registration successful',
            ...(!needsApproval && { token: signToken(user) }),
            user: sanitizeUser(user)
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @route   POST /api/auth/login
 * @desc    Login user
 * @access  Public
 */
exports.login = async (req, res, next) => {
    try {
        const { studentId, pin } = req.body;

        // Find user
        const user = await User.findOne({
            where: { studentId: studentId.toUpperCase() }
        });

        if (!user) {
            res.locals.wrongPin = true;
            return res.status(401).json({
                success: false,
                message: 'Invalid credentials'
            });
        }

        // Check PIN
        const isMatch = await user.comparePin(pin);
        if (!isMatch) {
            res.locals.wrongPin = true;
            return res.status(401).json({
                success: false,
                message: 'Invalid credentials'
            });
        }

        // Check status
        if (user.status !== 'active') {
            return res.status(403).json({
                success: false,
                message: 'Account is suspended or closed'
            });
        }

        // Update last login
        user.lastLogin = new Date();
        await user.save();

        // Get wallet
        const wallet = await Wallet.findOne({ where: { userId: user.id } });

        // Get merchant profile if applicable
        let merchantProfile = null;
        if (user.role === 'merchant') {
            merchantProfile = await Merchant.findOne({ where: { userId: user.id } });
        }

        // Generate token
        const token = signToken(user);

        res.json({
            success: true,
            message: 'Login successful',
            token,
            user: {
                ...sanitizeUser(user),
                walletBalance: parseFloat(wallet?.balance || 0),
                ...(merchantProfile && {
                    businessName: merchantProfile.businessName,
                    businessType: merchantProfile.businessType,
                    location: merchantProfile.location
                })
            }
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @route   GET /api/auth/me
 * @desc    Get current user
 * @access  Private
 */
exports.getMe = async (req, res, next) => {
    try {
        const wallet = await Wallet.findOne({ where: { userId: req.user.id } });

        let merchantProfile = null;
        if (req.user.role === 'merchant') {
            merchantProfile = await Merchant.findOne({ where: { userId: req.user.id } });
        }

        res.json({
            success: true,
            user: {
                ...sanitizeUser(req.user),
                walletBalance: parseFloat(wallet?.balance || 0),
                ...(merchantProfile && {
                    businessName: merchantProfile.businessName,
                    businessType: merchantProfile.businessType,
                    location: merchantProfile.location
                })
            }
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @route   PUT /api/auth/change-pin
 * @desc    Change user PIN
 * @access  Private
 */
exports.changePin = async (req, res, next) => {
    try {
        const { currentPin, newPin } = req.body;

        // Verify current PIN
        const isMatch = await req.user.comparePin(currentPin);
        if (!isMatch) {
            res.locals.wrongPin = true;
            // 400, not 401: the session itself is still valid
            return res.status(400).json({
                success: false,
                message: 'Current PIN is incorrect'
            });
        }

        // Update PIN
        req.user.pin = newPin;
        await req.user.save();

        res.json({
            success: true,
            message: 'PIN changed successfully'
        });
    } catch (error) {
        next(error);
    }
};
