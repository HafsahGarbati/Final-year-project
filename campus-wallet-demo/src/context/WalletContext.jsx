import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { initialTransactions, generateTransactionRef, generateId } from '../data/mockData';
import { loadTransactions, saveTransactions, loadSettings, saveSettings } from '../utils/localStorage';
import { useAuth } from './AuthContext';
import { useNotification } from './NotificationContext';
import { formatCurrency, validateAmount, delay, isToday } from '../utils/helpers';

const WalletContext = createContext(null);

const defaultSettings = {
    minTransaction: 10,
    maxTransaction: 50000,
    defaultDailyLimit: 50000,
    merchantCommission: 1.5,
};

export const useWallet = () => {
    const context = useContext(WalletContext);
    if (!context) {
        throw new Error('useWallet must be used within a WalletProvider');
    }
    return context;
};

export const WalletProvider = ({ children }) => {
    const [transactions, setTransactions] = useState(() => loadTransactions(initialTransactions));
    const [settings, setSettings] = useState(() => ({ ...defaultSettings, ...loadSettings({}) }));
    const [loading, setLoading] = useState(false);
    const { currentUser, getUserById, adjustBalances } = useAuth();
    const { showNotification } = useNotification();

    useEffect(() => {
        saveTransactions(transactions);
    }, [transactions]);

    useEffect(() => {
        saveSettings(settings);
    }, [settings]);

    const updateSettings = useCallback((updates) => {
        setSettings(prev => ({ ...prev, ...updates }));
    }, []);

    const addTransaction = useCallback((details) => {
        const transaction = {
            id: generateId(),
            ref: generateTransactionRef(),
            fee: 0,
            status: 'completed',
            timestamp: new Date().toISOString(),
            ...details
        };
        setTransactions(prev => [transaction, ...prev]);
        return transaction;
    }, []);

    // What a user has spent today. Derived from the ledger, so it resets at midnight.
    const getDailySpent = useCallback((userId = null) => {
        const id = userId || currentUser?.id;
        return transactions
            .filter(txn => txn.senderId === id && txn.status === 'completed' && isToday(txn.timestamp))
            .reduce((sum, txn) => sum + txn.amount, 0);
    }, [currentUser, transactions]);

    // Check that `user` can spend `amount` right now
    const checkAmount = useCallback((amount, user) => validateAmount(
        amount,
        user?.walletBalance || 0,
        user?.dailyLimit,
        getDailySpent(user?.id),
        settings
    ), [getDailySpent, settings]);

    // Get current user balance
    const getBalance = useCallback((userId = null) => {
        const id = userId || currentUser?.id;
        if (!id) return 0;
        const user = getUserById(id);
        return user?.walletBalance || 0;
    }, [currentUser, getUserById]);

    // Get transaction history for a user
    const getTransactionHistory = useCallback((userId = null, limit = 50) => {
        const id = userId || currentUser?.id;
        if (!id) return [];

        return transactions
            .filter(txn => txn.senderId === id || txn.receiverId === id)
            .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
            .slice(0, limit);
    }, [currentUser, transactions]);

    // Get recent transactions for dashboard
    const getRecentTransactions = useCallback((limit = 5) => {
        return getTransactionHistory(null, limit);
    }, [getTransactionHistory]);

    // Send money to another user
    const sendMoney = useCallback(async (receiverId, amount, description = '') => {
        if (!currentUser) {
            return { success: false, error: 'Not authenticated' };
        }

        setLoading(true);

        try {
            // Validate recipient
            const receiver = getUserById(receiverId);
            if (!receiver) {
                throw new Error('Recipient not found');
            }
            if (receiver.status === 'suspended') {
                throw new Error('Recipient account is suspended');
            }
            if (receiverId === currentUser.id) {
                throw new Error('Cannot send money to yourself');
            }

            // Validate amount
            const numAmount = parseFloat(amount);
            const validation = checkAmount(numAmount, currentUser);

            if (!validation.valid) {
                throw new Error(validation.error);
            }

            // Simulate processing delay
            await delay(1500);

            adjustBalances({ [currentUser.id]: -numAmount, [receiver.id]: numAmount });

            const transaction = addTransaction({
                senderId: currentUser.id,
                senderName: currentUser.name,
                receiverId: receiver.id,
                receiverName: receiver.name,
                amount: numAmount,
                type: receiver.role === 'merchant' ? 'payment' : 'transfer',
                description: description || `Transfer to ${receiver.name}`,
                category: receiver.businessType || 'Transfer'
            });

            setLoading(false);
            showNotification('success', `Successfully sent ${formatCurrency(numAmount)} to ${receiver.name}`);

            return { success: true, transaction };
        } catch (error) {
            setLoading(false);
            showNotification('error', error.message);
            return { success: false, error: error.message };
        }
    }, [currentUser, getUserById, checkAmount, adjustBalances, addTransaction, showNotification]);

    // Load funds into wallet (simulated)
    const loadFunds = useCallback(async (amount, source = 'Bank Transfer') => {
        if (!currentUser) {
            return { success: false, error: 'Not authenticated' };
        }

        setLoading(true);

        try {
            const numAmount = parseFloat(amount);
            if (isNaN(numAmount) || numAmount <= 0) {
                throw new Error('Invalid amount');
            }
            if (numAmount < 100) {
                throw new Error('Minimum deposit is ₦100');
            }

            // Simulate processing delay
            await delay(2000);

            adjustBalances({ [currentUser.id]: numAmount });

            const transaction = addTransaction({
                senderId: 'SYSTEM',
                senderName: 'System',
                receiverId: currentUser.id,
                receiverName: currentUser.name,
                amount: numAmount,
                type: 'deposit',
                description: `Wallet top-up via ${source}`,
                category: 'Deposit'
            });

            setLoading(false);
            showNotification('success', `Successfully loaded ${formatCurrency(numAmount)}`);

            return { success: true, transaction };
        } catch (error) {
            setLoading(false);
            showNotification('error', error.message);
            return { success: false, error: error.message };
        }
    }, [currentUser, adjustBalances, addTransaction, showNotification]);

    // Add funds to a user's wallet (for admin)
    const addFundsToUser = useCallback((userId, amount) => {
        if (currentUser?.role !== 'admin') return { success: false, error: 'Not authorized' };

        const user = getUserById(userId);
        const numAmount = parseFloat(amount);
        if (!user) return { success: false, error: 'User not found' };
        if (user.walletBalance === undefined) return { success: false, error: 'User does not have a wallet' };
        if (!(numAmount > 0)) return { success: false, error: 'Please enter a valid amount' };

        adjustBalances({ [userId]: numAmount });
        addTransaction({
            senderId: currentUser.id,
            senderName: 'Admin Credit',
            receiverId: user.id,
            receiverName: user.name,
            amount: numAmount,
            type: 'deposit',
            description: 'Funds added by administrator',
            category: 'Deposit'
        });
        return { success: true };
    }, [currentUser, getUserById, adjustBalances, addTransaction]);

    // Process payment (for merchants)
    const processPayment = useCallback(async (payerId, amount, description = '') => {
        if (!currentUser || currentUser.role !== 'merchant') {
            return { success: false, error: 'Not authorized' };
        }

        setLoading(true);

        try {
            // Validate payer
            const payer = getUserById(payerId);
            if (!payer) {
                throw new Error('Student not found');
            }
            if (payer.status === 'suspended') {
                throw new Error('Student account is suspended');
            }
            if (payer.role !== 'student') {
                throw new Error('Can only accept payments from students');
            }

            // Validate amount
            const numAmount = parseFloat(amount);
            const validation = checkAmount(numAmount, payer);

            if (!validation.valid) {
                throw new Error(validation.error);
            }

            // Simulate processing delay
            await delay(1500);

            adjustBalances({ [payer.id]: -numAmount, [currentUser.id]: numAmount });

            const transaction = addTransaction({
                senderId: payer.id,
                senderName: payer.name,
                receiverId: currentUser.id,
                receiverName: currentUser.name,
                amount: numAmount,
                type: 'payment',
                description: description || `Payment to ${currentUser.name}`,
                category: currentUser.businessType || 'Payment'
            });

            setLoading(false);
            showNotification('success', `Payment of ${formatCurrency(numAmount)} received from ${payer.name}`);

            return { success: true, transaction };
        } catch (error) {
            setLoading(false);
            showNotification('error', error.message);
            return { success: false, error: error.message };
        }
    }, [currentUser, getUserById, checkAmount, adjustBalances, addTransaction, showNotification]);

    // Get all transactions (for admin)
    const getAllTransactions = useCallback((limit = 100) => {
        return [...transactions]
            .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
            .slice(0, limit);
    }, [transactions]);

    // Get merchant sales summary
    const getMerchantSales = useCallback((merchantId = null, startDate = null, endDate = null) => {
        const id = merchantId || currentUser?.id;
        if (!id) return { total: 0, count: 0, transactions: [] };

        const now = new Date();
        const start = startDate || new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const end = endDate || now;

        const merchantTxns = transactions.filter(txn => {
            const txnDate = new Date(txn.timestamp);
            return txn.receiverId === id &&
                txn.type === 'payment' &&
                txn.status === 'completed' &&
                txnDate >= start &&
                txnDate <= end;
        });

        return {
            total: merchantTxns.reduce((sum, txn) => sum + txn.amount, 0),
            count: merchantTxns.length,
            transactions: merchantTxns
        };
    }, [currentUser, transactions]);

    // Reset transactions and settings to initial state
    const resetTransactions = useCallback(() => {
        setTransactions(initialTransactions);
        setSettings(defaultSettings);
    }, []);

    // Pick up transactions made in another tab
    const refreshTransactions = useCallback(() => {
        setTransactions(loadTransactions(initialTransactions));
    }, []);

    const value = {
        transactions,
        loading,
        getBalance,
        getTransactionHistory,
        getRecentTransactions,
        sendMoney,
        loadFunds,
        processPayment,
        getAllTransactions,
        getMerchantSales,
        resetTransactions,
        refreshTransactions,
        addFundsToUser,
        getDailySpent,
        checkAmount,
        settings,
        updateSettings,
    };

    return (
        <WalletContext.Provider value={value}>
            {children}
        </WalletContext.Provider>
    );
};

export default WalletContext;
