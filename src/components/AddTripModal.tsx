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
    <ModalDialog titleId="driver-trip-title" onClose={onClose} className="w-full max-w-md rounded-2xl bg-white shadow-2xl dark:bg-gray-900">
        <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-gray-700">
          <h2 id="driver-trip-title" className="text-2xl font-bold text-gray-900 dark:text-white">Agregar Viaje</h2>
          <button
            type="button" aria-label="Cerrar formulario"
            onClick={onClose}
            className="p-2 text-gray-400 dark:text-gray-300 hover:text-gray-600 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-all duration-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div>
            <label htmlFor="name" className="block text-sm font-semibold text-gray-700 mb-2">
              Nombre del Pasajero
            </label>
            <input
              type="text"
              id="name"
              data-initial-focus
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all duration-200 outline-none"
              placeholder="Ej: Juan Pérez"
              required
            />
          </div>

          <div>
            <label htmlFor="address" className="block text-sm font-semibold text-gray-700 mb-2">
              Dirección de Destino
            </label>
            <input
              type="text"
              id="address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all duration-200 outline-none"
              placeholder="Ej: Av. Principal 123"
              required
            />
          </div>

          <div>
            <label htmlFor="price" className="block text-sm font-semibold text-gray-700 mb-2">
              Tarifa (ARS)
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 font-medium">$</span>
              <input
                type="number"
                id="price"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full pl-8 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all duration-200 outline-none"
                placeholder="0.00"
                step="0.01"
                min="0"
                required
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-4">
            {error && <p role="alert" className="basis-full text-sm font-medium text-red-600">{error}</p>}
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-5 py-3 border-2 border-gray-300 text-gray-700 font-medium rounded-lg hover:bg-gray-50 transition-all duration-200"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="flex-1 px-5 py-3 bg-emerald-600 text-white font-medium rounded-lg hover:bg-emerald-700 transition-all duration-200 shadow-md hover:shadow-lg"
            >
              {isSaving ? 'Guardando...' : 'Agregar'}
            </button>
          </div>
        </form>
    </ModalDialog>
  );
}
