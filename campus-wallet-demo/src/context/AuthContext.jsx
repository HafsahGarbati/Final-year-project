import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authAPI, adminAPI } from '../services/api';

const AuthContext = createContext(null);

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};

export const AuthProvider = ({ children }) => {
    const [currentUser, setCurrentUser] = useState(null);
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    // Initialize - check for existing session
    useEffect(() => {
        const initializeAuth = async () => {
            if (authAPI.isAuthenticated()) {
                try {
                    const response = await authAPI.getMe();
                    if (response.success) {
                        setCurrentUser(response.user);
                    } else {
                        authAPI.logout();
                    }
                } catch (err) {
                    console.error('Session validation failed:', err);
                    authAPI.logout();
                }
            }
            setLoading(false);
        };

        initializeAuth();
    }, []);

    // Login function
    const login = useCallback(async (studentId, pin) => {
        setError(null);
        setLoading(true);

        try {
            const response = await authAPI.login(studentId.toUpperCase(), pin);

            if (response.success) {
                setCurrentUser(response.user);
                setLoading(false);
                return { success: true, user: response.user };
            } else {
                setError(response.message);
                setLoading(false);
                return { success: false, error: response.message };
            }
        } catch (err) {
            const errorMessage = err.message || 'Login failed';
            setError(errorMessage);
            setLoading(false);
            return { success: false, error: errorMessage };
        }
    }, []);

    // Register function
    const register = useCallback(async (userData) => {
        setError(null);
        setLoading(true);

        try {
            const response = await authAPI.register(userData);

            if (response.success) {
                setCurrentUser(response.user);
                setLoading(false);
                return { success: true, user: response.user };
            } else {
                setError(response.message);
                setLoading(false);
                return { success: false, error: response.message };
            }
        } catch (err) {
            const errorMessage = err.message || 'Registration failed';
            setError(errorMessage);
            setLoading(false);
            return { success: false, error: errorMessage };
        }
    }, []);

    // Logout function
    const logout = useCallback(() => {
        authAPI.logout();
        setCurrentUser(null);
        setError(null);
    }, []);

    // Update current user data (refresh from server)
    const refreshCurrentUser = useCallback(async () => {
        try {
            const response = await authAPI.getMe();
            if (response.success) {
                setCurrentUser(response.user);
                return response.user;
            }
        } catch (err) {
            console.error('Failed to refresh user:', err);
        }
        return null;
    }, []);

    // Change PIN
    const changePin = useCallback(async (currentPin, newPin) => {
        try {
            const response = await authAPI.changePin(currentPin, newPin);
            return response;
        } catch (err) {
            return { success: false, error: err.message || 'Failed to change PIN' };
        }
    }, []);

    // Get user by studentId (for lookups) - searches from loaded users or fetches
    const getUserById = useCallback((studentId) => {
        // First check if it's the current user
        if (currentUser && currentUser.studentId === studentId) {
            return currentUser;
        }
        // Look in loaded users array
        return users.find(u => u.studentId === studentId);
    }, [currentUser, users]);

    // Get all users (for admin) or search users (for students/merchants)
    const getAllUsers = useCallback(async () => {
        try {
            // Use admin endpoint for admins, auth endpoint for others
            if (currentUser?.role === 'admin') {
                const response = await adminAPI.getUsers(1, 100);
                if (response.success) {
                    setUsers(response.users || []);
                    return response.users || [];
                }
            } else {
                // Use the new auth/users endpoint for students/merchants
                const response = await authAPI.searchUsers('', 100);
                if (response.success) {
                    setUsers(response.users || []);
                    return response.users || [];
                }
            }
        } catch (err) {
            console.error('Failed to get users:', err);
        }
        return [];
    }, [currentUser?.role]);

    // Toggle user status (for admin)
    const toggleUserStatus = useCallback(async (userId, newStatus) => {
        try {
            const response = await adminAPI.updateUserStatus(userId, newStatus);
            if (response.success) {
                // Update local users array
                setUsers(prev => prev.map(u =>
                    u.id === userId ? { ...u, status: newStatus } : u
                ));
            }
            return response;
        } catch (err) {
            return { success: false, error: err.message };
        }
    }, []);

    // Add funds to user wallet (for admin)
    const addFundsToUser = useCallback(async (userId, amount) => {
        try {
            const response = await adminAPI.addFundsToUser(userId, amount);
            if (response.success) {
                // Refresh user list to get updated balance
                await getAllUsers();
            }
            return response;
        } catch (err) {
            return { success: false, error: err.message };
        }
    }, [getAllUsers]);

    const value = {
        currentUser,
        users,
        loading,
        error,
        isAuthenticated: !!currentUser,
        login,
        register,
        logout,
        changePin,
        getUserById,
        getAllUsers,
        toggleUserStatus,
        addFundsToUser,
        refreshCurrentUser,
        setUsers,
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
};

export default AuthContext;
