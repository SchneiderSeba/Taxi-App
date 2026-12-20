import type { Expense, Profile, Trip, UserSettings } from '../../types';
import type { Tables } from '../../supabase/database.types';

import { effectiveStatus, parseStatus } from '../../features/trips/lifecycle';

type DriverTripRow = Omit<Tables<'Trips'>, 'done_by_customer' | 'completed_at' | 'customer_id'> & { passenger_request?: boolean };

export function parseTripRow(row: DriverTripRow): Trip {
  return {
    id: row.id,
    owner_id: row.owner_id,
    name: row.name,
    done: row.done as Trip['done'],
    status: effectiveStatus(parseStatus(row.status), row.expires_at ?? undefined),
    statusUpdatedAt: row.status_updated_at ?? undefined,
    scheduledAt: row.scheduled_at ?? undefined,
    scheduledTimezone: row.scheduled_timezone ?? undefined,
    expiresAt: row.expires_at ?? undefined,
    address: row.address ?? undefined,
    price: row.price ?? undefined,
    price_currency: row.price_currency ?? undefined,
    created_at: row.created_at,
    passengerRequest: row.passenger_request ?? false,
    pickup: row.pickup ?? undefined,
    destination: row.destination ?? undefined,
    passenger_phone: row.passenger_phone ?? undefined,
    preferred_time: row.preferred_time ?? undefined,
  };
}

export function parseExpenseRow(row: Tables<'Expenses'>): Expense {
  if (row.amount === null || row.date === null || row.type === null) {
    throw new Error(`Gasto incompleto: ${row.id}`);
  }

  return {
    id: row.id,
    owner_id: row.owner_id,
    type: row.type,
    amount: row.amount,
    date: row.date,
  };
}

export function parseProfileRow(row: Tables<'UsersProfile'>): Profile {
  return {
    id: row.id,
    owner_id: row.owner_id,
    username: row.username,
    displayName: row.displayName ?? undefined,
    email: row.email,
    phone: row.phone === null ? undefined : String(row.phone),
    carModel: row.carModel || undefined,
    carPlate: row.carPlate || undefined,
    pictureUrl: row.pictureUrl ?? undefined,
    created_at: row.created_at,
    available: row.available ?? false,
  };
}

export function isUserSettings(value: unknown): value is UserSettings {
  if (typeof value !== 'object' || value === null) return false;
  const settings = value as Record<string, unknown>;
  return ['gasUnitCost', 'insuranceMonthly', 'registrationMonthly'].every(
    (key) => typeof settings[key] === 'number' && Number.isFinite(settings[key]) && Number(settings[key]) >= 0,
  );
}
