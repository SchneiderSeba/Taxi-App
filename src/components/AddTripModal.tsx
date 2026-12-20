import { ModalDialog } from '../shared/ui/ModalDialog';
import { X } from 'lucide-react';
import { useState } from 'react';
import type { NewDriverTrip } from '../features/trips/trip.service';

interface AddTripModalProps {
  onClose: () => void;
  onAdd: (trip: NewDriverTrip) => Promise<void>;
}

export default function AddTripModal({ onClose, onAdd }: AddTripModalProps) {
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [price, setPrice] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !address || !price) return;
    setIsSaving(true);
    setError(null);
    try {
      await onAdd({
        name,
        address,
        price: parseFloat(price)
      });
      onClose();
    } catch {
      setError('No pudimos guardar el viaje. Revisa los datos e intenta nuevamente.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ModalDialog titleId="driver-trip-title" onClose={onClose} className="max-w-md">
        <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-gray-700">
          <h2 id="driver-trip-title" className="ui-subtitle">Agregar Viaje</h2>
          <button
            type="button" aria-label="Cerrar formulario"
            onClick={onClose}
            className="ui-icon shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div>
            <label htmlFor="name" className="block text-sm font-semibold mb-2">
              Nombre del Pasajero
            </label>
            <input
              type="text"
              id="name"
              data-initial-focus
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="ui-field w-full"
              placeholder="Ej: Juan Pérez"
              required
            />
          </div>

          <div>
            <label htmlFor="address" className="block text-sm font-semibold mb-2">
              Dirección de Destino
            </label>
            <input
              type="text"
              id="address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="ui-field w-full"
              placeholder="Ej: Av. Principal 123"
              required
            />
          </div>

          <div>
            <label htmlFor="price" className="block text-sm font-semibold mb-2">
              Tarifa (ARS)
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 ui-muted font-medium">$</span>
              <input
                type="number"
                id="price"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="ui-field w-full ui-field-prefixed"
                placeholder="0.00"
                step="0.01"
                min="0"
                required
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-4">
            {error && <p role="alert" className="basis-full ui-notice" data-tone="danger">{error}</p>}
            <button
              type="button"
              onClick={onClose}
              className="ui-button flex-1"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="ui-button ui-primary flex-1"
            >
              {isSaving ? 'Guardando...' : 'Agregar'}
            </button>
          </div>
        </form>
    </ModalDialog>
  );
}
