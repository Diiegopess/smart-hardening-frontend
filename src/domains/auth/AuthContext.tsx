import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { LoginResponse, AuthUser } from './auth.types';
import { setAuthToken, clearAuthToken } from '../../core/tokenHelper';
import { fetchCurrentProfile, logoutSession, refreshToken } from './authService';
import { logSuccessfulLogin } from './authLogging';
import { API_ERROR_EVENTS } from '../../core/api/apiClient';
import { isAxiosError } from 'axios';

type AuthContextValue = {
  user: AuthUser | null;
  loading: boolean;
  hasPermission: (permission: string) => boolean;
  hasAnyPermission: (permissions: string[]) => boolean;
  hasAnyRole: (roles: string[]) => boolean;
  login: (payload: LoginResponse) => Promise<void>;
  logout: () => Promise<void>;
  refreshUserProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const authVersion = useRef(0);

  const loadUserProfile = useCallback(async (
    shouldApply: () => boolean = () => true,
  ): Promise<AuthUser> => {
    try {
      const profile = await fetchCurrentProfile();
      if (shouldApply()) setUser(profile);
      return profile;
    } catch (error) {
      if (shouldApply()) {
        clearAuthToken();
        setUser(null);
      }
      throw new Error('No se pudo validar la sesión actual.', { cause: error });
    }
  }, []);

  useEffect(() => {
    let isCurrent = true;
    const versionAtStart = authVersion.current;

    void refreshToken()
      .then((session) => {
        if (!isCurrent || authVersion.current !== versionAtStart) return;
        setAuthToken(session.access_token);
        return loadUserProfile(
          () => isCurrent && authVersion.current === versionAtStart,
        );
      })
      .catch((error: unknown) => {
        if (!isCurrent || authVersion.current !== versionAtStart) return;
        clearAuthToken();
        setUser(null);
        if (!isAxiosError(error) || error.response?.status !== 401) {
          console.error('Unable to restore the browser session.', error);
        }
      })
      .finally(() => {
        if (isCurrent && authVersion.current === versionAtStart) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [loadUserProfile]);

  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null);
    };
    window.addEventListener(API_ERROR_EVENTS.unauthorized, handleUnauthorized);
    return () => {
      window.removeEventListener(API_ERROR_EVENTS.unauthorized, handleUnauthorized);
    };
  }, []);

  const login = async (payload: LoginResponse) => {
    const loginVersion = ++authVersion.current;
    setLoading(true);
    setAuthToken(payload.access_token);
    try {
      const profile = await loadUserProfile(
        () => authVersion.current === loginVersion,
      );
      if (authVersion.current === loginVersion) logSuccessfulLogin(profile);
    } finally {
      if (authVersion.current === loginVersion) setLoading(false);
    }
  };

  const logout = async () => {
    const logoutVersion = ++authVersion.current;
    try {
      await logoutSession();
    } catch {
      // Si falla la revocación en backend, limpiamos localmente de todos modos
    } finally {
      if (authVersion.current === logoutVersion) {
        clearAuthToken();
        setUser(null);
        setLoading(false);
      }
    }
  };

  const refreshUserProfile = async () => {
    await loadUserProfile();
  };

  const hasPermission = (permission: string) =>
    Boolean(user?.is_superuser || user?.permissions?.includes(permission));
  const hasAnyPermission = (permissions: string[]) =>
    Boolean(user?.is_superuser || permissions.some((permission) => user?.permissions?.includes(permission)));
  const hasAnyRole = (roles: string[]) =>
    Boolean(user?.roles.some((role) => roles.includes(role)));

  return (
    <AuthContext.Provider value={{ user, loading, hasPermission, hasAnyPermission, hasAnyRole, login, logout, refreshUserProfile }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}