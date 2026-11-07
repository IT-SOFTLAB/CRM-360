"use client";
 
import React, { createContext, useState, useEffect, useContext } from 'react';
import { User, AuthForm } from '../types/user';
import { authService } from '../services/auth.service';
import { ToastContext } from './ToastContext';
import { DEFAULT_AUTH_FORM } from '../utils/constants';
import api from '../services/api';
 
export interface AuthContextType {
  mounted: boolean;
  setMounted: React.Dispatch<React.SetStateAction<boolean>>;
  /** true once the silent token-refresh check on page load is complete */
  authReady: boolean;
  user: User | null;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
  authMode: 'login' | 'register' | 'setup'| 'forgotPassword' ;
  setAuthMode: React.Dispatch<React.SetStateAction<'login' | 'register' | 'setup' | 'forgotPassword'>>;
  authForm: AuthForm;
  setAuthForm: React.Dispatch<React.SetStateAction<AuthForm>>;
  handleAuthSubmit: (e: React.FormEvent, onSuccess?: () => void) => Promise<void>;
  handleLogout: () => void;
  selectQuickAccount: (email: string) => void;
}
 
export const AuthContext = createContext<AuthContextType | undefined>(undefined);
 
export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mounted, setMounted] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authMode, setAuthMode] = useState<'login' | 'register' |"forgotPassword"| 'setup'>('login');
  const [authForm, setAuthForm] = useState<AuthForm>(DEFAULT_AUTH_FORM);
 
  const toastCtx = useContext(ToastContext);
 
  useEffect(() => {
    setMounted(true);
 
    const initialize = async () => {
      // Che setup status
 
      // Restore user from localStorage
      const savedUser = localStorage.getItem('crm_user');
      if (!savedUser) {
        // No saved session — ready immediately
        setAuthReady(true);
        return;
      }
 
      // Silently refresh the accessToken cookie or token fallback so API calls work on reload
            // Silently refresh the crm_accessToken cookie or token fallback so API calls work on reload
            // Silently refresh the crm_accessToken cookie or token fallback so API calls work on reload
      try {
        const storedRefreshToken =
          localStorage.getItem('crm_refreshToken') || localStorage.getItem('refreshToken');

        const refreshRes = await api.post('/auth/refresh', {
          refreshToken: storedRefreshToken,
          crm_refreshToken: storedRefreshToken
        });

        const newAccessToken = refreshRes.data?.crm_accessToken || refreshRes.data?.accessToken;
        const newRefreshToken = refreshRes.data?.crm_refreshToken || refreshRes.data?.refreshToken;

        if (newAccessToken) {
          localStorage.setItem('crm_accessToken', newAccessToken);
          localStorage.setItem('token', newAccessToken);
        }
        if (newRefreshToken) {
          localStorage.setItem('crm_refreshToken', newRefreshToken);
          localStorage.setItem('refreshToken', newRefreshToken);
        if (newRefreshToken) {
          localStorage.setItem('crm_refreshToken', newRefreshToken);
          localStorage.setItem('refreshToken', newRefreshToken);
        }

        // Token refreshed — restore user from localStorage
        setUser(JSON.parse(savedUser));
      } catch {
        // Refresh token expired or invalid — force logout
        localStorage.removeItem('crm_user');
        localStorage.removeItem('crm_accessToken');
        localStorage.removeItem('crm_accessToken');
        localStorage.removeItem('token');
        localStorage.removeItem('crm_refreshToken');
        localStorage.removeItem('crm_refreshToken');
        localStorage.removeItem('refreshToken');
        setUser(null);
        // router.push("/login")
        // window.location.href = 'https://www.itsoftlab360.com/login';
      } finally {
        setAuthReady(true);
      }
    };
 
    initialize();
  }, []);
 
  const handleAuthSubmit = async (e: React.FormEvent, onSuccess?: () => void) => {
    e.preventDefault();
    if (!toastCtx) return;
 
    if (authMode === 'login') {
      try {
        const res = await authService.login({ email: authForm.email, password: authForm.password });
        if (res && res.user) {
          setUser(res.user);
          localStorage.setItem('crm_user', JSON.stringify(res.user));
          toastCtx.addToast('success', `Welcome back, ${res.user.name}!`);
          if (onSuccess) onSuccess();
        }
      } catch (err: any) {
        const errMsg = err?.response?.data?.message || 'Invalid email or password';
        toastCtx.addToast('error', errMsg);
        throw err;
      }
    } else if (authMode === 'register') {
      // Normal register is disabled in production CRM but we support fallback register for development
      if (authForm.password !== authForm.confirmPassword) {
        toastCtx.addToast('error', 'Passwords do not match');
        return;
      }
      const res = await authService.register({
        name: authForm.name,
        email: authForm.email,
        phone: authForm.phone,
        password: authForm.password,
        company: authForm.company,
        role: authForm.role
      });
      if (res && res.user) {
        setUser(res.user);
        localStorage.setItem('crm_user', JSON.stringify(res.user));
        toastCtx.addToast('success', `Account created successfully! Welcome, ${res.user.name}`);
        if (onSuccess) onSuccess();
      } else {
        toastCtx.addToast('error', 'Registration failed. Setup may already be complete.');
      }
    }
  };



     const handleLogout = async () => {
    setUser(null);
    localStorage.removeItem('crm_user');
    localStorage.removeItem('crm_accessToken');
    localStorage.removeItem('crm_accessToken');
    localStorage.removeItem('token');
    localStorage.removeItem('crm_refreshToken');
    localStorage.removeItem('crm_refreshToken');
    localStorage.removeItem('refreshToken');
    setAuthForm(DEFAULT_AUTH_FORM);
    try {
      await authService.logout();
    } catch (err) {
      console.warn('API error logging out:', err);
    }
    if (toastCtx) {
      toastCtx.addToast('info', 'Logged out successfully');
    }
    // router.push("/login")
    // window.location.href = 'https://www.itsoftlab360.com/login';
  };
  const selectQuickAccount = (email: string) => {
    setAuthForm(prev => ({ ...prev, email, password: 'password' }));
  };
 
  return (
    <AuthContext.Provider value={{
      mounted,
      setMounted,
      authReady,
      user,
      setUser,
      authMode,
      setAuthMode,
      authForm,
      setAuthForm,
      handleAuthSubmit,
      handleLogout,
      selectQuickAccount,
    }}>
      {children}
    </AuthContext.Provider>
  );
};