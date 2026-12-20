import { useState, type FormEvent } from 'react';
import type { Profile } from '../types';
import type { CustomerProfile } from '../features/customer/customer-profile.service';
import { initialTripForm, type TripRequestForm } from '../features/customer/useCustomerReservation';
import { serviceErrorMessage } from '../lib/serviceError';
import { ModalDialog } from '../shared/ui/ModalDialog';
import { NewTripForm } from './NewTripForm';

export function TripRequestDialog({ driver: selectedDriver, profile, onClose, onSubmit }: {
  driver: Profile; profile: CustomerProfile | null; onClose: () => void;
  onSubmit: (driver: Profile, form: TripRequestForm) => Promise<void>;
}) {
  const [form, setForm] = useState({ ...initialTripForm, passengerName: profile?.full_name ?? '', phone: profile?.phone ?? '' });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const handleChange = (field: keyof TripRequestForm, value: string) => {
    setForm(previous => ({
      ...previous, [field]: value,
      ...(field === 'pickup' ? { pickupRef: undefined } : field === 'destination' ? { destinationRef: undefined } : {}),
    }));
  };
  const handleSubmitRequest = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setFormError(null);
    try { await onSubmit(selectedDriver, form); }
    catch (error) { setFormError(error instanceof Error ? error.message : serviceErrorMessage(null)); }
    finally { setSubmitting(false); }
  };
  return <ModalDialog titleId="trip-request-title" onClose={onClose}
    className="max-w-lg">
            <div className="flex items-center justify-between p-4 sm:p-6 border-b border-gray-200 dark:border-gray-800">
              <div>
                <p className="text-xs sm:text-sm ui-muted">Solicitar viaje con</p>
                <h3 id="trip-request-title" className="ui-subtitle break-words">{selectedDriver.displayName || selectedDriver.username}</h3>
              </div>
              <button
                type="button"
                aria-label="Cerrar solicitud"
                onClick={onClose}
                className="ui-icon shrink-0"
              >
                ×
              </button>
            </div>

            <NewTripForm
              handleSubmitRequest={handleSubmitRequest}
              handleChange={handleChange}
              onSelectPlace={(field, text, ref) => setForm(previous => ({
                ...previous, [field]: text, [field === 'pickup' ? 'pickupRef' : 'destinationRef']: ref,
              }))}
              {...form}
              formError={formError}
              onClose={onClose}
              submitting={submitting}
            />

  </ModalDialog>;
}
