import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
    type ReactNode,
} from 'react';
import { api, getStoredToken, setStoredToken } from '../api';
import type { UserProfile } from '../types';

interface AuthContextValue {
    user: UserProfile | null;
    loading: boolean;
    login: (identifier: string, password: string) => Promise<UserProfile>;
    register: (username: string, email: string, password: string) => Promise<UserProfile>;
    logout: () => Promise<void>;
    refreshUser: () => Promise<UserProfile | null>;
    enableSeller: () => Promise<UserProfile>;
    updateProfile: (username: string, email: string) => Promise<UserProfile>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<UserProfile | null>(null);
    const [loading, setLoading] = useState<boolean>(() => Boolean(getStoredToken()));

    const refreshUser = useCallback(async (): Promise<UserProfile | null> => {
        const token = getStoredToken();
        if (!token) {
            setUser(null);
            setLoading(false);
            return null;
        }
        try {
            const res = await api.me();
            setUser(res.user);
            return res.user;
        } catch {
            setStoredToken(null);
            setUser(null);
            return null;
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (getStoredToken()) {
            void refreshUser();
        }
    }, [refreshUser]);

    const login = useCallback(async (identifier: string, password: string) => {
        const res = await api.login({ identifier, password });
        setStoredToken(res.token);
        setUser(res.user);
        return res.user;
    }, []);

    const register = useCallback(
        async (username: string, email: string, password: string) => {
            const res = await api.register({ username, email, password });
            setStoredToken(res.token);
            setUser(res.user);
            return res.user;
        },
        [],
    );

    const logout = useCallback(async () => {
        try {
            if (getStoredToken()) {
                await api.logout();
            }
        } catch {
            // Clear client session even if server logout fails
        } finally {
            setStoredToken(null);
            setUser(null);
        }
    }, []);

    const enableSeller = useCallback(async () => {
        const res = await api.enableSeller();
        setUser(res.user);
        return res.user;
    }, []);

    const updateProfile = useCallback(async (username: string, email: string) => {
        const res = await api.updateProfile({ username, email });
        setUser(res.user);
        return res.user;
    }, []);

    const value = useMemo<AuthContextValue>(
        () => ({
            user,
            loading,
            login,
            register,
            logout,
            refreshUser,
            enableSeller,
            updateProfile,
        }),
        [user, loading, login, register, logout, refreshUser, enableSeller, updateProfile],
    );

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
    const ctx = useContext(AuthContext);
    if (!ctx) {
        throw new Error('useAuth must be used within AuthProvider');
    }
    return ctx;
}
