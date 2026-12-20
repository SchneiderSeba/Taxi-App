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
export const formatArs = (value: number) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', currencyDisplay: 'code' }).format(value);
