import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { serviceErrorMessage } from '../../lib/serviceError';
import { AuthContext } from './auth-context';
import { getCurrentSession, signOut, subscribeToAuthChanges } from './auth.service';
import { ensureCustomerProfile, hasDriverProfile } from '../customer/customer-profile.service';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [account, setAccount] = useState<
    { id: string; type: 'driver' | 'customer' } | { id: string; type: null; error: string } | null
  >(null);
  const [profileRevision, setProfileRevision] = useState(0);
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
    setAccount(current => current?.id === user.id && current.type === null ? null : current);
    void hasDriverProfile(user.id)
      .then(async (isDriver) => {
        if (!active) return;
        if (isDriver) return 'driver' as const;
        await ensureCustomerProfile(user.id, {
          fullName: typeof user.user_metadata.full_name === 'string' ? user.user_metadata.full_name : undefined,
          phone: typeof user.user_metadata.phone === 'string' ? user.user_metadata.phone : undefined,
        });
        return 'customer' as const;
      })
      .then((type) => {
        if (active && type) {
          setAccount({ id: user.id, type });
          setError(null);
        }
      })
      .catch(() => {
        if (active) setAccount({
          id: user.id, type: null,
          error: 'No pudimos verificar tu tipo de cuenta. Revisá tu conexión e intentá nuevamente.',
        });
      });

    return () => { active = false; };
  }, [user, profileRevision]);

  const retryProfile = useCallback(() => {
    setAccount(null);
    setProfileRevision(value => value + 1);
  }, []);

  const resolvedAccount = user && account?.id === user.id ? account : null;
  const profileError = resolvedAccount?.type === null ? resolvedAccount.error : null;

  useEffect(() => {
    if (!profileError) return;
    window.addEventListener('online', retryProfile);
    return () => window.removeEventListener('online', retryProfile);
  }, [profileError, retryProfile]);

  const logout = useCallback(async () => {
    await signOut();
    setUser(null);
    setAccount(null);
    setError(null);
  }, []);

  const accountType = resolvedAccount?.type ?? null;
  const isInitializing = sessionLoading || Boolean(user && !resolvedAccount);

  const value = useMemo(() => ({
    accountType,
    user,
    isAuthenticated: Boolean(user),
    isInitializing,
    error,
    profileError,
    retryProfile,
    logout,
  }), [accountType, user, isInitializing, error, profileError, retryProfile, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
