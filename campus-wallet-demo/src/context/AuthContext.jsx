import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api, getToken, setToken, clearToken, setSessionExpiredHandler } from '@/lib/api';
import { useNotification } from './NotificationContext';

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
    const [loading, setLoading] = useState(() => !!getToken());
    const { showNotification } = useNotification();

    const logout = useCallback(() => {
        clearToken();
        setCurrentUser(null);
    }, []);

    useEffect(() => {
        setSessionExpiredHandler(() => {
            logout();
            showNotification('warning', 'Your session has expired. Please sign in again.');
        });
    }, [logout, showNotification]);

    // Reload the signed-in user, including their balance
    const refreshUser = useCallback(() => {
        const token = getToken();
        if (!token) return Promise.resolve();
        return api.get('/auth/me').then(({ user }) => {
            // Skip a reply that arrives after signing out or switching account
            if (getToken() === token) setCurrentUser(user);
        });
    }, []);

    // Resume an existing session
    useEffect(() => {
        if (!getToken()) return;
        refreshUser()
            .catch(error => {
                if (error.status === 403) logout(); // suspended or closed
                if (error.status !== 401) showNotification('error', error.message);
            })
            .finally(() => setLoading(false));
    }, [refreshUser, logout, showNotification]);

    const login = useCallback(async (studentId, pin) => {
        try {
            const { token, user } = await api.post('/auth/login', { studentId, pin });
            setToken(token);
            setCurrentUser(user);
            return { success: true, user };
        } catch (error) {
            return { success: false, error: error.message };
        }
    }, []);

    // Students are signed in straight away. Merchants get only a message: an admin must activate them.
    const register = useCallback(async (details) => {
        try {
            const { token, user, message } = await api.post('/auth/register', details);
            if (token) {
                setToken(token);
                setCurrentUser(user);
            }
            return { success: true, signedIn: !!token, message };
        } catch (error) {
            return { success: false, error: error.message };
        }
    }, []);

    const value = {
        currentUser,
        loading,
        isAuthenticated: !!currentUser,
        login,
        register,
        logout,
        refreshUser,
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
};

export default AuthContext;
