import { createContext } from 'react';
import type { User } from '@supabase/supabase-js';

export type AuthContextValue = {
  accountType: 'driver' | 'customer' | null;
  user: User | null;
  isAuthenticated: boolean;
  isInitializing: boolean;
  error: string | null;
  profileError: string | null;
  retryProfile: () => void;
  logout: () => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);
