// Client for the BUK Pay backend.
//
// Requests go to /api on the same address as the app, which nginx (Docker) or
// Vite (development) forwards to the backend. So it works from any LAN address.
// Set VITE_API_URL at build time when the backend lives on another host.
const host = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const API_ROOT = `${host}/api`;
const TOKEN_KEY = 'bukpay_token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) => localStorage.setItem(TOKEN_KEY, token);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

export class ApiError extends Error {
    constructor(message, status) {
        super(message);
        this.name = 'ApiError';
        this.status = status; // 0 when the server could not be reached
    }
}

// Called when the server rejects our token. AuthProvider registers this.
let onSessionExpired = () => { };
export const setSessionExpiredHandler = (handler) => { onSessionExpired = handler; };

// Drop the parameters that are unset, so filters can be passed straight through
const queryString = (query) => {
    const used = Object.entries(query).filter(([, value]) => value !== undefined && value !== '' && value !== 'all');
    return used.length ? `?${new URLSearchParams(used)}` : '';
};
export const withQuery = (path, query) => path + queryString(query);

const request = async (method, path, body) => {
    const token = path === '/auth/login' ? null : getToken();

    let response;
    let data;
    try {
        response = await fetch(API_ROOT + path, {
            method,
            headers: {
                ...(body && { 'Content-Type': 'application/json' }),
                ...(token && { Authorization: `Bearer ${token}` })
            },
            body: body && JSON.stringify(body)
        });
        data = await response.json();
    } catch {
        // Either no connection, or a proxy answered with an HTML error page
        throw new ApiError('Cannot reach the BUK Pay server. Please try again.', 0);
    }

    if (!response.ok) {
        // Ignore a late reply to a token that has already been replaced
        if (response.status === 401 && token && token === getToken()) onSessionExpired();
        throw new ApiError(data.message || 'Something went wrong', response.status);
    }
    return data;
};

export const api = {
    get: (path) => request('GET', path),
    post: (path, body) => request('POST', path, body),
    put: (path, body) => request('PUT', path, body)
};

/** The backend's DECIMAL columns arrive as strings; give screens plain numbers and dates. */
export const toTransaction = (txn) => ({
    ...txn,
    ref: txn.transactionRef,
    amount: Number(txn.amount),
    fee: Number(txn.fee),
    timestamp: txn.completedAt || txn.createdAt
});
