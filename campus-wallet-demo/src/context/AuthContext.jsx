import { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { initialUsers, findUserById, authenticateUser as authUser } from '../data/mockData';
import { loadUsers, saveUsers, loadCurrentUser, saveCurrentUser, clearCurrentUser } from '../utils/localStorage';
import { roundMoney } from '../utils/helpers';

const AuthContext = createContext(null);

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};

export const AuthProvider = ({ children }) => {
    const [users, setUsers] = useState(() => loadUsers(initialUsers));
    // Only the ID is session state. The user itself always comes from `users`,
    // so a balance can never differ between the two.
    const [currentUserId, setCurrentUserId] = useState(() => loadCurrentUser()?.id ?? null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    const currentUser = useMemo(() => {
        const user = currentUserId ? findUserById(users, currentUserId) : null;
        return user?.status === 'active' ? user : null;
    }, [users, currentUserId]);

    useEffect(() => {
        saveUsers(users);
    }, [users]);

    // Login function
    const login = useCallback(async (id, pin) => {
        setError(null);
        setLoading(true);

        // Simulate network delay
        await new Promise(resolve => setTimeout(resolve, 800));

        const result = authUser(users, id.toUpperCase(), pin);

        if (result.success) {
            // Update last login time
            const updatedUser = {
                ...result.user,
                lastLogin: new Date().toISOString()
            };

            setUsers(prev => prev.map(u =>
                u.id === updatedUser.id ? { ...u, lastLogin: updatedUser.lastLogin } : u
            ));
            setCurrentUserId(updatedUser.id);
            saveCurrentUser({ id: updatedUser.id });
            setLoading(false);
            return { success: true, user: updatedUser };
        } else {
            setError(result.error);
            setLoading(false);
            return { success: false, error: result.error };
        }
    }, [users]);

    // Logout function
    const logout = useCallback(() => {
        setCurrentUserId(null);
        clearCurrentUser();
        setError(null);
    }, []);

    // Update user data
    const updateUser = useCallback((userId, updates) => {
        setUsers(prev => prev.map(u =>
            u.id === userId ? { ...u, ...updates } : u
        ));
    }, []);

    // Apply balance changes to several users in one step: { [userId]: delta }
    const adjustBalances = useCallback((deltas) => {
        setUsers(prev => prev.map(u =>
            u.id in deltas
                ? { ...u, walletBalance: roundMoney((u.walletBalance || 0) + deltas[u.id]) }
                : u
        ));
    }, []);

    // Change PIN
    const changePin = useCallback(async (userId, currentPin, newPin) => {
        const user = findUserById(users, userId);
        if (!user) return { success: false, error: 'User not found' };
        if (user.pin !== currentPin) return { success: false, error: 'Current PIN is incorrect' };
        if (newPin.length !== 4 || !/^\d+$/.test(newPin)) {
            return { success: false, error: 'PIN must be 4 digits' };
        }

        updateUser(userId, { pin: newPin });
        return { success: true };
    }, [users, updateUser]);

    // Get user by ID
    const getUserById = useCallback((id) => {
        return findUserById(users, id);
    }, [users]);

    // Get all users (for admin)
    const getAllUsers = useCallback(() => {
        return users;
    }, [users]);

    // Toggle user status (for admin)
    const toggleUserStatus = useCallback((userId) => {
        const user = findUserById(users, userId);
        if (!user) return { success: false, error: 'User not found' };

        const newStatus = user.status === 'active' ? 'suspended' : 'active';
        updateUser(userId, { status: newStatus });
        return { success: true, status: newStatus };
    }, [users, updateUser]);

    // Reset data to initial state
    const resetData = useCallback(() => {
        setUsers(initialUsers);
    }, []);

    const value = {
        currentUser,
        users,
        loading,
        error,
        isAuthenticated: !!currentUser,
        login,
        logout,
        updateUser,
        changePin,
        getUserById,
        getAllUsers,
        toggleUserStatus,
        adjustBalances,
        resetData,
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
};

export default AuthContext;
