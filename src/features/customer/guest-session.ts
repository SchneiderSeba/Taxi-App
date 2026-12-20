// Only the digest is stored with a reservation. The credential never enters a URL.
export function getGuestCredential(): string {
  const key = 'taxi.guest.v2';
  try {
    const saved = localStorage.getItem(key);
    if (saved && /^guest_[0-9a-f]{64}$/.test(saved)) return saved;
  } catch {
    // The guest can still reserve in this tab when storage is disabled.
  }
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const created = 'guest_' + Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  try { localStorage.setItem(key, created); } catch { /* session stays in memory */ }
  return created;
}
