// ==============================================================================
// Authentication Context — Single Super Admin Role State
// ==============================================================================

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authService } from '../services/authService';
import { tokenStorage } from '../services/api';
import { queryClient } from '../config/queryClient';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const checkAuth = useCallback(async () => {
    const token = tokenStorage.get();
    if (!token) {
      setUser(null);
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      const admin = await authService.getCurrentUser();
      setUser(admin);
      setError(null);
    } catch (err) {
      console.warn('[Auth Check Error]:', err.message);
      tokenStorage.remove();
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAuth();

    // Listen for 401 unauthorized events dispatched by api.js
    const handleUnauthorized = () => {
      queryClient.clear();
      setUser(null);
    };

    window.addEventListener('final_qms:unauthorized', handleUnauthorized);
    return () => {
      window.removeEventListener('final_qms:unauthorized', handleUnauthorized);
    };
  }, [checkAuth]);

  const login = async (email, password) => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await authService.login(email, password);
      queryClient.clear(); // Ensure clean query cache for new session
      setUser(data.admin);
      return data.admin;
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    try {
      await authService.logout();
    } finally {
      queryClient.clear(); // Purge all cached server state on logout
      setUser(null);
    }
  };

  const updateUser = (updatedAdmin) => {
    setUser((prev) => ({
      ...prev,
      ...updatedAdmin,
    }));
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isLoading,
        error,
        login,
        logout,
        updateUser,
        refreshSession: checkAuth,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
