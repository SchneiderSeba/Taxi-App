export type FuelExpenseIntent = { ownerId: string; requestId: string; day: string; amount: number };
export class FuelIntentRejected extends Error {}

type PendingFuel = { intent: FuelExpenseIntent | null; unreadable: boolean };
const storageKey = (ownerId: string) => 'taxi-app:pending-fuel:' + ownerId;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function loadPendingFuel(ownerId: string): PendingFuel {
  try {
    const raw = sessionStorage.getItem(storageKey(ownerId));
    if (raw === null) return { intent: null, unreadable: false };
    const value = JSON.parse(raw) as FuelExpenseIntent;
    if (value?.ownerId !== ownerId || !uuid.test(value.requestId) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value.day) ||
      typeof value.amount !== 'number' || !Number.isFinite(value.amount) || value.amount < 0) throw new Error();
    return { intent: value, unreadable: false };
  } catch {
    // Do not start a new operation if a prior request cannot be recovered.
    return { intent: null, unreadable: true };
  }
}

export function prepareFuelIntent(ownerId: string, day: string, amount: number): FuelExpenseIntent {
  if (!navigator.onLine) throw new Error('Sin conexión');
  const pending = loadPendingFuel(ownerId);
  if (pending.unreadable) throw new Error('No se pudo recuperar el intento.');
  if (pending.intent) return pending.intent;
  const intent: FuelExpenseIntent = { ownerId, requestId: crypto.randomUUID(), day, amount };
  // Persist the operation identity before sending. This is not a recorded expense
  // or an offline write queue; only an explicit online retry can submit it.
  sessionStorage.setItem(storageKey(ownerId), JSON.stringify(intent));
  return intent;
}

export function clearPendingFuel(intent: FuelExpenseIntent) {
  try {
    if (loadPendingFuel(intent.ownerId).intent?.requestId === intent.requestId) sessionStorage.removeItem(storageKey(intent.ownerId));
  } catch {
    // A replay of this key is safe; don't turn confirmation into a new submission.
  }
}
