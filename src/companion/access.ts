/** A local view of service-verified access. Sensitive operations reauthorize on the server. */
type Access = {
  active?: unknown; tier?: string; expiresAt?: string;
  companion?: { edition?: string; expiresAt?: string } | null;
};
export type Edition = 'free' | 'pro' | 'pro_plus' | 'platinum';
export function editionOf(value?: Access | null, now = Date.now()): Edition {
  if (value?.active !== true || !(Date.parse(value.expiresAt || '') > now)) return 'free';
  if (value.tier === 'pro') return 'pro';
  if (value.tier !== 'pro_plus') return 'free';
  if (value.companion?.edition === 'platinum' && Date.parse(value.companion.expiresAt || '') > now) return 'platinum';
  return 'pro_plus';
}
export function allowances(value?: Access | null, now = Date.now()) {
  const edition = editionOf(value, now);
  const platinum = edition === 'platinum';
  const plus = platinum || edition === 'pro_plus';
  return {
    edition, platinum, plus,
    widgets: platinum ? 24 : edition === 'free' ? 5 : 15,
    signs: plus ? 12 : edition === 'pro' ? 5 : 1,
    profiles: platinum ? 3 : 1,
    rescue: true, simulations: edition !== 'free', twin: platinum,
  };
}
