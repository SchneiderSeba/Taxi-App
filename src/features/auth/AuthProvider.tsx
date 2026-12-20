import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { serviceErrorMessage } from '../../lib/serviceError';
import { AuthContext } from './auth-context';
import { getCurrentSession, signOut, subscribeToAuthChanges } from './auth.service';
import { ensureCustomerProfile, hasDriverProfile } from '../customer/customer-profile.service';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [account, setAccount] = useState<{ id: string; type: 'driver' | 'customer' | null } | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let receivedAuthEvent = false;

    void getCurrentSession()
      .then((session) => {
        if (active && !receivedAuthEvent) setUser(session?.user ?? null);
      })
      .catch((sessionError: unknown) => {
        if (active && !receivedAuthEvent) setError(serviceErrorMessage(sessionError instanceof Error ? sessionError : null));
      })
      .finally(() => {
        if (active && !receivedAuthEvent) setSessionLoading(false);
      });

    const subscription = subscribeToAuthChanges((_event, session) => {
      if (!active) return;
      receivedAuthEvent = true;
      setUser(session?.user ?? null);
      setSessionLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setAccount(null);
      return;
    }

    let active = true;
    void hasDriverProfile(user.id)
      .then(async (isDriver) => {
        if (isDriver) return 'driver' as const;
        await ensureCustomerProfile(user.id, {
          fullName: typeof user.user_metadata.full_name === 'string' ? user.user_metadata.full_name : undefined,
          phone: typeof user.user_metadata.phone === 'string' ? user.user_metadata.phone : undefined,
        });
        return 'customer' as const;
      })
      .then((type) => {
        if (active) {
          setAccount({ id: user.id, type });
          setError(null);
        }
      })
      .catch((profileError: unknown) => {
        if (active) {
          setAccount({ id: user.id, type: null });
          setError(serviceErrorMessage(profileError instanceof Error ? profileError : null));
        }
      });

    return () => { active = false; };
  }, [user]);

  const logout = useCallback(async () => {
    await signOut();
    setUser(null);
    setAccount(null);
  }, []);

  const accountType = user && account?.id === user.id ? account.type : null;
  const isInitializing = sessionLoading || Boolean(user && account?.id !== user.id);

  const value = useMemo(() => ({
    accountType,
    user,
    isAuthenticated: Boolean(user),
    isInitializing,
    error,
    logout,
  }), [accountType, user, isInitializing, error, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
