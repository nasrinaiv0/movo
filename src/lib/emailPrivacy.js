/**
 * Presentation-only concealment. Never substitute this value for a real email
 * in authentication, receipts, password resets or database ownership checks.
 */
export function maskEmail(value) {
  const text = String(value || '').trim();
  const parts = text.split('@');
  if (parts.length !== 2 || !parts[0] || !parts[1] || !parts[1].includes('.')) return '••••';
  const [local, host] = parts;
  const dot = host.lastIndexOf('.');
  const base = host.slice(0, dot);
  const suffix = host.slice(dot);
  const exposedLocal = [...local].slice(0, local.length > 2 ? 2 : 1).join('');
  return exposedLocal + '••••@' + [...base].slice(0,1).join('') + '••••' + suffix;
}

// A provider can supply the address itself or a private relay ID as the name.
// Do not undo the email mask in the greeting or the row above it.
export function profileDisplayName(preferred, user) {
  const email = String(user?.email || '').trim().toLowerCase();
  const relay = email.endsWith('@privaterelay.appleid.com') ? email.split('@')[0] : '';
  for (const value of [preferred, user?.user_metadata?.full_name]) {
    const name = typeof value === 'string' ? value.trim() : '';
    if (!name || name.toLowerCase() === email || name.toLowerCase() === relay) continue;
    return name;
  }
  return '';
}
