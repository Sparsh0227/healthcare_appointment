import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, Role } from '../types';
import { ApiService } from '../services/api';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (token: string, user: User) => void;
  logout: () => void;
  switchDemoRole: (role: Role) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(localStorage.getItem('care_token'));
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const fetchCurrentUser = async () => {
    try {
      const storedToken = localStorage.getItem('care_token');
      if (storedToken) {
        const res = await ApiService.getMe();
        setUser(res.user);
      }
    } catch (e) {
      console.warn('Session expired or invalid token');
      localStorage.removeItem('care_token');
      setToken(null);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCurrentUser();
  }, []);

  const login = (newToken: string, newUser: User) => {
    localStorage.setItem('care_token', newToken);
    setToken(newToken);
    setUser(newUser);
  };

  const logout = () => {
    localStorage.removeItem('care_token');
    setToken(null);
    setUser(null);
  };

  const refreshProfile = async () => {
    await fetchCurrentUser();
  };

  const switchDemoRole = async (targetRole: Role) => {
    setIsLoading(true);
    try {
      const demoAccounts = await ApiService.getDemoAccounts();
      let targetAccount;

      if (targetRole === 'ADMIN') {
        targetAccount = demoAccounts.admin;
      } else if (targetRole === 'DOCTOR') {
        targetAccount = demoAccounts.doctor;
      } else {
        targetAccount = demoAccounts.patient;
      }

      if (targetAccount) {
        const res = await ApiService.login({
          email: targetAccount.email,
          password: targetAccount.password,
        });
        login(res.token, res.user);
      }
    } catch (err: any) {
      console.error('Quick switch failed:', err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        login,
        logout,
        switchDemoRole,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
