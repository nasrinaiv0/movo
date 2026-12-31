/*
 * Usage streak: consecutive days on which the person opened Movo. Badges unlock at milestones and stay earned
 * (best streak), even after a streak resets. Stored in preferences, so it follows a signed-in person across devices.
 */
// Visible hierarchy: Bronze (3/7/14 days), Silver (30/60), Gold (100), Platinum (365).
// Internal IDs stay stable to preserve earned progress.
export const BADGES = [
  { days: 3, id: 'b3', name: 'Getting started', color: '#2fa36b', tier: 'standard' },
  { days: 7, id: 'b7', name: 'One-week streak', color: '#f0743a', tier: 'standard' },
  { days: 14, id: 'b14', name: 'Two-week habit', color: '#2f7ff0', tier: 'standard' },
  { days: 30, id: 'b30', name: 'Monthly regular', color: '#6f7d92', tier: 'pro' },
  { days: 60, id: 'b60', name: 'Steady tracker', color: '#4d5fd6', tier: 'pro' },
  { days: 100, id: 'b100', name: '100-day streak', color: '#c8951f', tier: 'max' },
  { days: 365, id: 'b365', name: 'A year with Movo', color: '#7c4dff', tier: 'ultra' },
];
export const TIER_LABEL = { standard: 'Bronze', pro: 'Silver', max: 'Gold', ultra: 'Platinum' };
export const badgeTone = tier => TIER_LABEL[tier]?.toLowerCase() || 'color';

const prevDay = (key) => { const d = new Date(`${key}T12:00:00`); d.setDate(d.getDate() - 1); return d.toLocaleDateString('en-CA'); };
const valid = (s) => s && typeof s === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(s.last || '') && Number.isFinite(s.count) && s.count > 0;

/** Counts today; returns the same object when today was already counted. */
export function updateStreak(streak, todayKey) {
  if (valid(streak) && streak.last === todayKey) return streak;
  const count = valid(streak) && streak.last === prevDay(todayKey) ? streak.count + 1 : 1;
  return { last: todayKey, count, best: Math.max(count, Number(streak?.best) || 0) };
}

/*
 * Plan badges (owner spec 2026-11-09): Pro unlocks every badge up to Gold and Pro+ unlocks Platinum too, whatever
 * the streak. The streak still counts and shows; a plan only lifts the badges it covers.
 */
const PLAN_TIER_LIMIT = { pro: 'max', pro_plus: 'ultra' };
const TIER_ORDER = ['standard', 'pro', 'max', 'ultra'];
export const badgeByPlan = (badge, plan) => {
  const limit = PLAN_TIER_LIMIT[plan];
  return !!limit && TIER_ORDER.indexOf(badge.tier) <= TIER_ORDER.indexOf(limit);
};
export const badgeEarned = (badge, streak, plan) => (Number(streak?.best) || 0) >= badge.days || badgeByPlan(badge, plan);
export const earnedBadges = (streak, plan) => BADGES.filter(b => badgeEarned(b, streak, plan));
export const nextBadge = (streak, plan) => BADGES.find(b => (Number(streak?.count) || 0) < b.days && !badgeByPlan(b, plan)) || null;
/** The badge unlocked by moving from `before` to `after`, if any. */
export const newlyEarned = (before, after) => BADGES.filter(b => (Number(before?.best) || 0) < b.days && (Number(after?.best) || 0) >= b.days).pop() || null;

/** Two devices' streaks: the more recent day wins; the best streak is the higher of the two. */
export function mergeStreak(local, cloud) {
  const a = valid(local) ? local : null; const b = valid(cloud) ? cloud : null;
  if (!a || !b) return a || b || null;
  const pick = a.last > b.last ? a : b.last > a.last ? b : (a.count >= b.count ? a : b);
  return { ...pick, best: Math.max(Number(a.best) || 0, Number(b.best) || 0, pick.count) };
}
