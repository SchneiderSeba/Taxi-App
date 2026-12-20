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
    className="w-full max-w-lg rounded-xl bg-white text-gray-900 shadow-2xl dark:bg-gray-900 dark:text-white sm:rounded-2xl">
            <div className="flex items-center justify-between p-4 sm:p-6 border-b border-gray-200 dark:border-gray-800">
              <div>
                <p className="text-xs sm:text-sm text-gray-500">Solicitar viaje con</p>
                <h3 id="trip-request-title" className="text-base sm:text-xl font-semibold text-gray-900 dark:text-white truncate">{selectedDriver.displayName || selectedDriver.username}</h3>
              </div>
              <button
                type="button"
                aria-label="Cerrar solicitud"
                onClick={onClose}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-2xl sm:text-3xl leading-none w-8 h-8 flex items-center justify-center shrink-0 min-h-[44px] min-w-[44px]"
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
