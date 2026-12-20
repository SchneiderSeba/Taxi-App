/// <reference types="@types/google.maps" />
import { useState, type FormEvent } from 'react';
import { Loader2, Send } from 'lucide-react';
import type { TripRequestForm } from '../features/customer/useCustomerReservation';
import { usePlacesLibrary, usePlacesSuggestions } from '../features/customer/usePlacesSuggestions';

function AddressField({ id, label, value, placeholder, library, onChange, onSelect }: {
  id: string; label: string; value: string; placeholder: string;
  library: google.maps.PlacesLibrary | null; onChange: (value: string) => void; onSelect: (text: string, ref: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const suggestions = usePlacesSuggestions(value, open, library);
  return <div className="relative" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }} onKeyDown={event => {
    if (event.key === 'Escape' && open && suggestions.length) {
      event.preventDefault();
      event.stopPropagation();
      document.getElementById(id)?.focus();
      setOpen(false);
    }
  }}>
    <label htmlFor={id} className="text-xs font-semibold text-gray-700 dark:text-gray-200 sm:text-sm">{label}</label>
    <input id={id} required value={value} onChange={event => { onChange(event.target.value); setOpen(true); }}
      onFocus={() => setOpen(true)} placeholder={placeholder} autoComplete="off"
      className="mt-1 min-h-11 w-full rounded-xl border border-gray-300 bg-gray-50 px-3 py-2.5 text-sm focus:ring-2 focus:ring-emerald-500 dark:border-gray-700 dark:bg-gray-800 sm:text-base" />
    {suggestions.length > 0 && <ul aria-label={`Sugerencias: ${label}`} className="absolute z-50 mt-2 max-h-56 w-full overflow-y-auto rounded-xl border bg-white shadow-lg dark:border-gray-700 dark:bg-gray-800">
      {suggestions.map(({ placePrediction }, index) => {
        if (!placePrediction) return null;
        const address = placePrediction.text.text;
        return <li key={placePrediction.placeId || index}><button type="button" className="w-full border-b px-3 py-3 text-left text-sm hover:bg-emerald-50 focus-visible:bg-emerald-50 dark:border-gray-700 dark:hover:bg-emerald-900 dark:focus-visible:bg-emerald-900"
          onClick={() => { onSelect(address, placePrediction.placeId); document.getElementById(id)?.focus(); setOpen(false); }}>
          {address}
        </button></li>;
      })}
    </ul>}
  </div>;
}

interface NewTripFormProps extends TripRequestForm {
  handleSubmitRequest: (event: FormEvent) => void;
  handleChange: (field: keyof TripRequestForm, value: string) => void;
  onSelectPlace: (field: 'pickup' | 'destination', text: string, ref: string) => void;
  formError: string | null;
  onClose: () => void;
  submitting: boolean;
}

export function NewTripForm({
  handleSubmitRequest, handleChange, onSelectPlace, passengerName, pickup, destination, phone,
  preferredTime, formError, onClose, submitting,
}: NewTripFormProps) {
  const { library, error: placesError } = usePlacesLibrary();
  return (
    <form onSubmit={handleSubmitRequest} className="p-4 sm:p-6 space-y-3 sm:space-y-4">
      <div>
        <label htmlFor="passengerName" className="text-xs sm:text-sm font-semibold text-gray-700 dark:text-gray-200">
          Nombre y apellido *
        </label>
        <input
          id="passengerName"
          data-initial-focus
          type="text"
          value={passengerName}
          onChange={(event) => handleChange('passengerName', event.target.value)}
          required
          autoComplete="name"
          className="mt-1 w-full px-3 sm:px-4 py-2.5 sm:py-3 rounded-xl border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm sm:text-base min-h-[44px]"
          placeholder="Ej: Carla Gómez"
        />
      </div>

      <AddressField id="pickup" label="Punto de partida *" value={pickup} placeholder="Dirección exacta"
        library={library} onChange={value => handleChange('pickup', value)}
        onSelect={(text, ref) => onSelectPlace('pickup', text, ref)} />
      <AddressField id="destination" label="Destino *" value={destination} placeholder="Ciudad o dirección"
        library={library} onChange={value => handleChange('destination', value)}
        onSelect={(text, ref) => onSelectPlace('destination', text, ref)} />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
        <div>
          <label htmlFor="phone" className="text-xs sm:text-sm font-semibold text-gray-700 dark:text-gray-200">
            Teléfono de contacto
          </label>
          <input
            id="phone"
            type="tel"
            value={phone}
            onChange={(event) => handleChange('phone', event.target.value)}
            autoComplete="tel"
            className="mt-1 w-full px-3 sm:px-4 py-2.5 sm:py-3 rounded-xl border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm sm:text-base min-h-[44px]"
            placeholder="Con código de área"
          />
        </div>
        <div>
          <label htmlFor="preferredTime" className="text-xs sm:text-sm font-semibold text-gray-700 dark:text-gray-200">
            Fecha y hora opcionales (Buenos Aires)
          </label>
          <input
            id="preferredTime"
            type="datetime-local"
            value={preferredTime}
            onChange={(event) => handleChange('preferredTime', event.target.value)}
            className="mt-1 w-full px-3 sm:px-4 py-2.5 sm:py-3 rounded-xl border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm sm:text-base min-h-[44px]"
          />
        </div>
      </div>

      {formError && (
        <p role="alert" className="text-xs sm:text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-2.5 sm:px-3 py-2">
          {formError}
        </p>
      )}

      {placesError ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Las sugerencias automáticas no están disponibles, pero puedes escribir las direcciones manualmente.
        </p>
      ) : null}

      <div className="flex gap-2 sm:gap-3 pt-2">
        <button
          type="button"
          onClick={onClose}
          className="flex-1 px-3 sm:px-5 py-2.5 sm:py-3 rounded-xl border border-gray-300 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 font-medium text-sm sm:text-base min-h-[48px]"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="flex-1 px-3 sm:px-5 py-2.5 sm:py-3 rounded-xl bg-emerald-600 text-white font-semibold hover:bg-emerald-700 disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 sm:gap-2 text-sm sm:text-base min-h-[48px]"
        >
          {submitting ? (
            <Loader2 className="w-4 h-4 sm:w-5 sm:h-5 animate-spin shrink-0" />
          ) : (
            <Send className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
          )}
          {submitting ? 'Enviando...' : 'Confirmar solicitud'}
        </button>
      </div>
    </form>
  );
}
