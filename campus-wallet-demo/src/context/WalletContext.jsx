import { createContext, useContext, useState, useCallback } from 'react';
import { walletAPI, transactionAPI, merchantAPI } from '../services/api';
import { useAuth } from './AuthContext';
import { useNotification } from './NotificationContext';

const WalletContext = createContext(null);

export const useWallet = () => {
    const context = useContext(WalletContext);
    if (!context) {
        throw new Error('useWallet must be used within a WalletProvider');
    }
    return context;
};

// Helper to format currency
const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-NG', {
        style: 'currency',
        currency: 'NGN',
        minimumFractionDigits: 2
    }).format(amount);
};

export const WalletProvider = ({ children }) => {
    const [transactions, setTransactions] = useState([]);
    const [loading, setLoading] = useState(false);
    const [walletSummary, setWalletSummary] = useState(null);
    const { currentUser, refreshCurrentUser } = useAuth();
    const { showNotification } = useNotification();

    // Get wallet balance (from current user or fetch fresh)
    const getBalance = useCallback(() => {
        return currentUser?.walletBalance || 0;
    }, [currentUser]);

    // Fetch wallet summary with spending stats
    const fetchWalletSummary = useCallback(async () => {
        try {
            const response = await walletAPI.getSummary();
            if (response.success) {
                setWalletSummary(response.summary);
                return response.summary;
            }
        } catch (err) {
            console.error('Failed to fetch wallet summary:', err);
        }
        return null;
    }, []);

    // Get transaction history
    const getTransactionHistory = useCallback(async (page = 1, limit = 20) => {
        setLoading(true);
        try {
            const response = await transactionAPI.getHistory(page, limit);
            if (response.success) {
                // Map API response to match component expectations
                const mappedTransactions = (response.transactions || []).map(txn => ({
                    id: txn.id,
                    ref: txn.transactionRef,
                    senderId: txn.senderId,
                    senderName: txn.senderName,
                    receiverId: txn.receiverId,
                    receiverName: txn.receiverName,
                    amount: parseFloat(txn.amount),
                    fee: parseFloat(txn.fee || 0),
                    type: txn.type,
                    status: txn.status,
                    description: txn.description,
                    timestamp: txn.completedAt || txn.createdAt,
                    category: txn.category
                }));
                setTransactions(mappedTransactions);
                setLoading(false);
                return {
                    transactions: mappedTransactions,
                    pagination: response.pagination
                };
            }
        } catch (err) {
            console.error('Failed to fetch transactions:', err);
            // Don't show notification for auth errors - user will be redirected to login
            if (err?.error?.response?.status !== 401) {
                showNotification('error', 'Failed to load transaction history');
            }
        }
        setLoading(false);
        return { transactions: [], pagination: null };
    }, [showNotification]);

    // Get recent transactions
    const getRecentTransactions = useCallback(async () => {
        try {
            const response = await transactionAPI.getRecent();
            if (response.success) {
                const mappedTransactions = (response.transactions || []).map(txn => ({
                    id: txn.id,
                    ref: txn.transactionRef,
                    senderId: txn.senderId,
                    senderName: txn.senderName,
                    receiverId: txn.receiverId,
                    receiverName: txn.receiverName,
                    amount: parseFloat(txn.amount),
                    fee: parseFloat(txn.fee || 0),
                    type: txn.type,
                    status: txn.status,
                    description: txn.description,
                    timestamp: txn.completedAt || txn.createdAt,
                    category: txn.category
                }));
                return mappedTransactions;
            }
        } catch (err) {
            console.error('Failed to fetch recent transactions:', err);
        }
        return [];
    }, []);

    // Send money to another user
    const sendMoney = useCallback(async (receiverStudentId, amount, description = '') => {
        if (!currentUser) {
            return { success: false, error: 'Not authenticated' };
        }

        setLoading(true);

        try {
            const response = await transactionAPI.sendMoney(
                receiverStudentId.toUpperCase(),
                parseFloat(amount),
                description
            );

            if (response.success) {
                // Refresh current user to get updated balance
                await refreshCurrentUser();

                setLoading(false);
                showNotification('success', `Successfully sent ${formatCurrency(amount)} to ${response.transaction.receiverName}`);

                return {
                    success: true,
                    transaction: {
                        id: response.transaction.id,
                        ref: response.transaction.ref,
                        amount: parseFloat(response.transaction.amount),
                        receiverName: response.transaction.receiverName,
                        timestamp: response.transaction.timestamp
                    },
                    newBalance: response.transaction.newBalance
                };
            } else {
                throw new Error(response.message);
            }
        } catch (err) {
            setLoading(false);
            const errorMessage = err.message || 'Transfer failed';
            showNotification('error', errorMessage);
            return { success: false, error: errorMessage };
        }
    }, [currentUser, refreshCurrentUser, showNotification]);

    // Load funds into wallet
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

            const response = await walletAPI.loadFunds(numAmount);

            if (response.success) {
                // Refresh current user to get updated balance
                await refreshCurrentUser();

                setLoading(false);
                showNotification('success', `Successfully loaded ${formatCurrency(numAmount)}`);

                return {
                    success: true,
                    transactionRef: response.transactionRef,
                    newBalance: response.newBalance
                };
            } else {
                throw new Error(response.message);
            }
        } catch (err) {
            setLoading(false);
            const errorMessage = err.message || 'Failed to load funds';
            showNotification('error', errorMessage);
            return { success: false, error: errorMessage };
        }
    }, [currentUser, refreshCurrentUser, showNotification]);

    // Process payment (for merchants)
    const processPayment = useCallback(async (payerStudentId, amount, description = '') => {
        if (!currentUser || currentUser.role !== 'merchant') {
            return { success: false, error: 'Not authorized' };
        }

        setLoading(true);

        try {
            const response = await merchantAPI.processPayment(
                payerStudentId.toUpperCase(),
                parseFloat(amount),
                description
            );

            if (response.success) {
                // Refresh current user to get updated balance
                await refreshCurrentUser();

                setLoading(false);
                showNotification('success', `Payment of ${formatCurrency(amount)} received from ${response.transaction.payerName}`);

                return {
                    success: true,
                    transaction: response.transaction,
                    newBalance: response.newBalance
                };
            } else {
                throw new Error(response.message);
            }
        } catch (err) {
            setLoading(false);
            const errorMessage = err.message || 'Payment processing failed';
            showNotification('error', errorMessage);
            return { success: false, error: errorMessage };
        }
    }, [currentUser, refreshCurrentUser, showNotification]);

    // Get merchant sales summary
    const getMerchantSales = useCallback(async (period = 'today') => {
        try {
            const response = await merchantAPI.getSales(period);
            if (response.success) {
                const sales = response.sales || {};
                return {
                    total: parseFloat(sales.totalSales || 0),
                    count: sales.transactionCount || 0,
                    transactions: sales.transactions || []
                };
            }
        } catch (err) {
            console.error('Failed to fetch merchant sales:', err);
        }
        return { total: 0, count: 0, transactions: [] };
    }, []);

    // Get merchant stats
    const getMerchantStats = useCallback(async () => {
        try {
            const response = await merchantAPI.getStats();
            if (response.success) {
                return response.stats;
            }
        } catch (err) {
            console.error('Failed to fetch merchant stats:', err);
        }
        return null;
    }, []);

    // Refresh balance
    const refreshBalance = useCallback(async () => {
        try {
            const response = await walletAPI.getBalance();
            if (response.success) {
                return response.balance;
            }
        } catch (err) {
            console.error('Failed to refresh balance:', err);
        }
        return currentUser?.walletBalance || 0;
    }, [currentUser]);

    const value = {
        transactions,
        loading,
        walletSummary,
        getBalance,
        fetchWalletSummary,
        getTransactionHistory,
        getRecentTransactions,
        sendMoney,
        loadFunds,
        processPayment,
        getMerchantSales,
        getMerchantStats,
        refreshBalance,
    };

    return (
        <WalletContext.Provider value={value}>
            {children}
        </WalletContext.Provider>
    );
};

export default WalletContext;
