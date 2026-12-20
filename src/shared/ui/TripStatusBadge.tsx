import { statusLabel } from '../../features/trips/lifecycle';
import type { TripStatus } from '../../types';

const tones: Record<TripStatus, string> = {
  requested: 'warning', accepted: 'info', en_route: 'info', arrived: 'info', in_progress: 'info',
  completed: 'success', cancelled: 'danger', no_show: 'warning', expired: 'warning', legacy_unverified: 'neutral',
};
export function TripStatusBadge({ status, live = false }: { status: TripStatus; live?: boolean }) {
  return <span className="ui-badge" data-tone={tones[status]} aria-live={live ? 'polite' : undefined}>
    {statusLabel[status]}
  </span>;
}
