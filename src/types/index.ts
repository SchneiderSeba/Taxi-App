export type TripStatus = 'requested' | 'accepted' | 'en_route' | 'arrived' | 'in_progress' | 'completed' | 'cancelled' | 'no_show' | 'expired' | 'legacy_unverified';

export interface Trip {
  id: number;
  owner_id: string;
  name: string;
  address?: string; // Solo para compatibilidad del frontend, no se usa en BD
  price?: number;
  price_currency?: string;
  done: 'pending' | 'completed' | 'cancelled';
  status: TripStatus;
  statusUpdatedAt?: string;
  scheduledAt?: string;
  scheduledTimezone?: string;
  expiresAt?: string;
  date?: string;
  created_at?: string;
  passengerRequest?: boolean;
  pickup?: string;
  destination?: string;
  passenger_phone?: string;
  preferred_time?: string;
}

export interface Expense {
  id?: number;
  owner_id: string;
  type: string;
  amount: number;
  date: string;
}

export interface UserSettings {
  gasUnitCost: number;
  insuranceMonthly: number;
  registrationMonthly: number;
}

export interface Profile {
  id: number;
  owner_id: string;
  username: string;
  displayName?: string;
  email?: string;
  phone?: string;
  carModel?: string;
  carPlate?: string;
  pictureUrl?: string;
  created_at: string;
  available?: boolean;
}

// export {};
// declare module 'react' {
//   interface IntrinsicElements {
//     'gmpx-place-autocomplete': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement>;
//   }
// }

export type ProfileEditableField = 'carModel' | 'carPlate' | 'pictureUrl' | 'available';
