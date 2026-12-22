import { clientSupaBase } from '../../supabase/client';
import { isUserSettings } from '../../shared/lib/domainParsers';
import { readVersionedStorage, writeVersionedStorage } from '../../shared/lib/storage';
import type { UserSettings } from '../../types';

const STORAGE_KEY = 'taxi-app:driver-settings';
const STORAGE_VERSION = 1;
const columns = 'gas_unit_cost, insurance_monthly, registration_monthly';

export const DEFAULT_SETTINGS: UserSettings = {
  gasUnitCost: 50,
  insuranceMonthly: 100,
  registrationMonthly: 50,
};

function key(ownerId: string): string {
  return `${STORAGE_KEY}:${ownerId}`;
}

export function loadCachedSettings(ownerId: string): UserSettings | null {
  // Never import unowned legacy values; a shared browser cannot prove provenance.
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem('settings');
    return readVersionedStorage(key(ownerId), STORAGE_VERSION, isUserSettings);
  } catch {
    return null;
  }
}

function cacheSettings(ownerId: string, settings: UserSettings) {
  try {
    writeVersionedStorage(key(ownerId), STORAGE_VERSION, settings);
  } catch {
    // A disabled or full cache must not invalidate a committed database write.
  }
}

function parseSettings(data: { gas_unit_cost: number | null; insurance_monthly: number | null; registration_monthly: number | null }): UserSettings {
  const settings = {
    gasUnitCost: data.gas_unit_cost ?? DEFAULT_SETTINGS.gasUnitCost,
    insuranceMonthly: data.insurance_monthly ?? DEFAULT_SETTINGS.insuranceMonthly,
    registrationMonthly: data.registration_monthly ?? DEFAULT_SETTINGS.registrationMonthly,
  };
  if (!isUserSettings(settings)) throw new Error('Configuración inválida.');
  return settings;
}

export async function getDriverSettings(ownerId: string): Promise<UserSettings> {
  const read = () => clientSupaBase.from('usersettings').select(columns).eq('owner_id', ownerId).maybeSingle();
  let { data, error } = await read();
  if (error) throw error;
  if (!data) {
    // Initialize from DB defaults; concurrent first reads never overwrite a configured row.
    const initialized = await clientSupaBase.from('usersettings').upsert({ owner_id: ownerId }, { onConflict: 'owner_id', ignoreDuplicates: true });
    if (initialized.error) throw initialized.error;
    ({ data, error } = await read());
    if (error) throw error;
  }
  if (!data) throw new Error('No pudimos verificar la configuración.');
  const settings = parseSettings(data);
  cacheSettings(ownerId, settings);
  return settings;
}

export async function saveDriverSettings(ownerId: string, settings: UserSettings): Promise<UserSettings> {
  if (!isUserSettings(settings)) throw new Error('Configuración inválida.');
  const { data, error } = await clientSupaBase.from('usersettings').upsert({
    owner_id: ownerId,
    gas_unit_cost: settings.gasUnitCost,
    insurance_monthly: settings.insuranceMonthly,
    registration_monthly: settings.registrationMonthly,
  }, { onConflict: 'owner_id' }).select(columns).single();
  if (error) throw error;
  if (!data) throw new Error('No pudimos verificar la configuración guardada.');
  const saved = parseSettings(data);
  cacheSettings(ownerId, saved);
  return saved;
}

export function isNetworkUnavailable(error: unknown): boolean {
  if (!navigator.onLine) return true;
  if (typeof error !== 'object' || error === null || !('message' in error)) return false;
  // PostgREST fetch failures have no server code; never mask authorization or SQL errors.
  if ('code' in error && error.code) return false;
  return /failed to fetch|networkerror|network request failed|load failed|fetch failed/i.test(String(error.message));
}
