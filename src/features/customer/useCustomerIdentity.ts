import { useEffect, useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { getGuestCredential } from './guest-session';
import { getCustomerProfile, type CustomerProfile } from './customer-profile.service';

export function useCustomerIdentity() {
  const auth = useAuth();
  const { user, accountType, isInitializing } = auth;
  const [guestCredential, setGuestCredential] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ id: string; profile: CustomerProfile | null } | null>(null);
  const accountId = !isInitializing && accountType === 'customer' ? user?.id : undefined;

  useEffect(() => {
    if (!isInitializing && !user && !guestCredential) setGuestCredential(getGuestCredential());
  }, [guestCredential, isInitializing, user]);

  useEffect(() => {
    if (!accountId) return;
    let active = true;
    void getCustomerProfile(accountId).then(profile => {
      if (active) setSaved({ id: accountId, profile });
    }).catch(() => {
      if (active) setSaved({ id: accountId, profile: null });
    });
    return () => { active = false; };
  }, [accountId]);

  return {
    ...auth,
    customerId: isInitializing ? null : user ? accountId ?? null : guestCredential,
    customerProfile: saved && saved.id === accountId ? saved.profile : null,
  };
}
