import type { TripStatus } from '../../types';

export const operationZone = 'America/Argentina/Buenos_Aires';
export const activeStatuses = ['requested', 'accepted', 'en_route', 'arrived', 'in_progress'] as const;
export const statusLabel: Record<TripStatus, string> = {
  requested: 'Solicitado', accepted: 'Aceptado', en_route: 'En camino', arrived: 'Llegó al origen',
  in_progress: 'En curso', completed: 'Finalizado', cancelled: 'Cancelado', no_show: 'Pasajero ausente',
  expired: 'Vencido', legacy_unverified: 'Histórico sin verificar',
};

export function parseStatus(value: string): TripStatus {
  if (!Object.prototype.hasOwnProperty.call(statusLabel, value)) throw new Error('Estado de viaje desconocido.');
  return value as TripStatus;
}
export function effectiveStatus(status: TripStatus, expiresAt?: string) {
  return status === 'requested' && expiresAt && Date.parse(expiresAt) <= Date.now() ? 'expired' : status;
}
export function isActive(status: TripStatus) {
  return activeStatuses.some(active => active === status);
}
export function formatTripTime(value: string, timeZone = operationZone) {
  return new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short', timeZone }).format(new Date(value));
}
export function operationDay(value: Date = new Date()) {
  const values = new Intl.DateTimeFormat('en-CA', { timeZone: operationZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(value);
  return ['year', 'month', 'day'].map(key => values.find(part => part.type === key)?.value).join('-');
}

export const passengerMilestones = ['requested', 'accepted', 'en_route', 'arrived', 'in_progress', 'completed'] as const;
const driverProgression: Partial<Record<TripStatus, { next: TripStatus; action: string }>> = {
  requested: { next: 'accepted', action: 'Aceptar' },
  accepted: { next: 'en_route', action: 'En camino' },
  en_route: { next: 'arrived', action: 'Llegué' },
  arrived: { next: 'in_progress', action: 'Iniciar viaje' },
  in_progress: { next: 'completed', action: 'Finalizar viaje' },
};

export function driverNextAction(status: TripStatus) {
  return driverProgression[status];
}
// Mirrors the server's advance_driver_trip rule: scheduled_at is an
// absolute timestamp and en_route is permitted exactly 60 minutes before it.
export function departureWaitMs(scheduledAt: string | undefined, now = Date.now()): number | null {
  if (!scheduledAt) return 0;
  const time = Date.parse(scheduledAt);
  return Number.isFinite(time) ? Math.max(0, time - 3_600_000 - now) : null;
}

export function formatDepartureWait(remainingMs: number): string {
  const seconds = Math.ceil(remainingMs / 1000);
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor(seconds % 86_400 / 3600);
  const minutes = Math.floor(seconds % 3600 / 60);
  const rest = seconds % 60;
  return [days && `${days} d`, (days || hours) && `${hours} h`, (days || hours || minutes) && `${minutes} min`, `${rest} s`].filter(Boolean).join(' ');
}

export function passengerCanCancel(status: TripStatus) {
  return status === 'requested' || status === 'accepted';
}
