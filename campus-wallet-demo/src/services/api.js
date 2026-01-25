// API Service for BUK Pay
// Centralized API communication layer

import axios from 'axios';

// API base URL - uses Vite proxy in development, direct URL in production
const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

// Create axios instance
const api = axios.create({
    baseURL: API_BASE_URL,
    headers: {
        'Content-Type': 'application/json',
    },
    timeout: 30000,
});

// Token management
const TOKEN_KEY = 'bukpay_token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) => localStorage.setItem(TOKEN_KEY, token);
export const removeToken = () => localStorage.removeItem(TOKEN_KEY);

// Request interceptor - add auth token
api.interceptors.request.use(
    (config) => {
        const token = getToken();
        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
    },
    (error) => Promise.reject(error)
);

// Response interceptor - handle errors
api.interceptors.response.use(
    (response) => response.data,
    (error) => {
        const message = error.response?.data?.message || error.message || 'An error occurred';

        // Handle 401 - unauthorized (token expired)
        if (error.response?.status === 401) {
            removeToken();
            // Optionally redirect to login
            window.location.href = '/';
        }

        return Promise.reject({ success: false, message, error });
    }
);

// ============================================
// AUTH API
// ============================================

export const authAPI = {
    /**
     * Login user with studentId and PIN
     */
    login: async (studentId, pin) => {
        const response = await api.post('/auth/login', { studentId, pin });
        if (response.success && response.token) {
            setToken(response.token);
        }
        return response;
    },

    /**
     * Register a new user
     */
    register: async (userData) => {
        const response = await api.post('/auth/register', userData);
        if (response.success && response.token) {
            setToken(response.token);
        }
        return response;
    },

    /**
     * Get current authenticated user
     */
    getMe: async () => {
        return api.get('/auth/me');
    },

    /**
     * Change user PIN
     */
    changePin: async (currentPin, newPin) => {
        return api.put('/auth/change-pin', { currentPin, newPin });
    },

    /**
     * Logout - clear token
     */
    logout: () => {
        removeToken();
    },

    /**
     * Check if user is authenticated
     */
    isAuthenticated: () => {
        return !!getToken();
    },

    /**
     * Search users for Send Money feature (accessible to any authenticated user)
     */
    searchUsers: async (search = '', limit = 50) => {
        const params = new URLSearchParams({ search, limit });
        return api.get(`/auth/users?${params.toString()}`);
    }
};

// ============================================
// WALLET API
// ============================================

export const walletAPI = {
    /**
     * Get wallet balance
     */
    getBalance: async () => {
        return api.get('/wallet/balance');
    },

    /**
     * Load funds into wallet
     */
    loadFunds: async (amount) => {
        return api.post('/wallet/load', { amount });
    },

    /**
     * Get wallet summary with spending stats
     */
    getSummary: async () => {
        return api.get('/wallet/summary');
    }
};

// ============================================
// TRANSACTION API
// ============================================

export const transactionAPI = {
    /**
     * Send money to another user
     */
    sendMoney: async (receiverStudentId, amount, description = '') => {
        return api.post('/transactions/send', {
            receiverStudentId,
            amount,
            description
        });
    },

    /**
     * Get transaction history with pagination
     */
    getHistory: async (page = 1, limit = 10, type = null, status = null) => {
        const params = new URLSearchParams({ page, limit });
        if (type) params.append('type', type);
        if (status) params.append('status', status);
        return api.get(`/transactions/history?${params.toString()}`);
    },

    /**
     * Get recent transactions (last 5)
     */
    getRecent: async () => {
        return api.get('/transactions/recent');
    },

    /**
     * Get single transaction by ID
     */
    getById: async (id) => {
        return api.get(`/transactions/${id}`);
    }
};

// ============================================
// MERCHANT API
// ============================================

export const merchantAPI = {
    /**
     * Process payment from a student
     */
    processPayment: async (payerStudentId, amount, description = '') => {
        return api.post('/merchants/process-payment', {
            payerStudentId,
            amount,
            description
        });
    },

    /**
     * Get merchant sales data
     */
    getSales: async (startDate = null, endDate = null) => {
        const params = new URLSearchParams();
        if (startDate) params.append('startDate', startDate);
        if (endDate) params.append('endDate', endDate);
        const query = params.toString();
        return api.get(`/merchants/sales${query ? `?${query}` : ''}`);
    },

    /**
     * Get merchant statistics
     */
    getStats: async () => {
        return api.get('/merchants/stats');
    }
};

// ============================================
// ADMIN API
// ============================================

export const adminAPI = {
    /**
     * Get all users
     */
    getUsers: async (page = 1, limit = 20, role = null, status = null) => {
        const params = new URLSearchParams({ page, limit });
        if (role) params.append('role', role);
        if (status) params.append('status', status);
        return api.get(`/admin/users?${params.toString()}`);
    },

    /**
     * Get user by ID
     */
    getUserById: async (id) => {
        return api.get(`/admin/users/${id}`);
    },

    /**
     * Update user status (suspend/activate)
     */
    updateUserStatus: async (userId, status) => {
        return api.put(`/admin/users/${userId}/status`, { status });
    },

    /**
     * Add funds to user wallet
     */
    addFundsToUser: async (userId, amount) => {
        return api.post(`/admin/users/${userId}/add-funds`, { amount });
    },

    /**
     * Get all transactions (admin view)
     */
    getTransactions: async (page = 1, limit = 20, type = null, status = null) => {
        const params = new URLSearchParams({ page, limit });
        if (type) params.append('type', type);
        if (status) params.append('status', status);
        return api.get(`/admin/transactions?${params.toString()}`);
    },

    /**
     * Get system statistics
     */
    getStats: async () => {
        return api.get('/admin/stats');
    }
};

// Export the axios instance for custom requests
export default api;
