import { User2, Pencil, Camera } from 'lucide-react';
import type { Profile, ProfileEditableField } from '../types';

export default function ProfileCard({ profile, onEditField }: {
  profile: Profile; onEditField: (field: ProfileEditableField) => void;
}) {
  const name = profile.displayName || profile.username || 'Conductor';
  return <section className="space-y-4" aria-label="Datos del conductor">
    <div className="flex flex-wrap items-center gap-3">
      {profile.pictureUrl ? <img src={profile.pictureUrl} alt="Foto del conductor" className="h-14 w-14 rounded-full object-cover" /> :
        <span className="ui-badge h-14 w-14 justify-center" data-tone="success"><User2 size={26} aria-hidden /></span>}
      <div className="min-w-0 flex-1 break-words"><h2 className="ui-subtitle">{name}</h2>
        <p className="ui-muted text-sm">{profile.email}</p>
        {profile.phone && <p className="ui-muted text-sm">Teléfono: {profile.phone}</p>}
      </div>
      <button type="button" className="ui-icon" aria-label="Editar foto de perfil" onClick={() => onEditField('pictureUrl')}><Camera size={17} aria-hidden /></button>
    </div>
    <dl className="grid gap-2 sm:grid-cols-2">
      {([
        ['Modelo', profile.carModel, 'carModel'], ['Patente', profile.carPlate, 'carPlate'],
        ['Disponibilidad', profile.available ? 'Disponible' : 'No disponible', 'available'],
      ] as const).map(([label, value, field]) => <div key={field} className="ui-card grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 p-3">
        <div><dt className="ui-muted text-sm">{label}</dt><dd className="font-semibold">{value || 'No informado'}</dd></div>
        <button type="button" className="ui-icon" aria-label={`Editar ${label.toLocaleLowerCase('es-AR')}`} onClick={() => onEditField(field)}><Pencil size={16} aria-hidden /></button>
      </div>)}
      <div className="ui-card p-3"><dt className="ui-muted text-sm">Miembro desde</dt>
        <dd className="font-semibold">{new Date(profile.created_at).toLocaleDateString('es-AR')}</dd>
      </div>
    </dl>
  </section>;
}
