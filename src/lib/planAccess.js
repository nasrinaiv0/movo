export const PLAN_LABELS = { free: 'Free', pro: 'Gold', pro_plus: 'Platinum' };
export const PRO_FEATURES = ['premiumStickers', 'portraitCards', 'cardAnimations', 'insights', 'customMoneyFlow', 'styleUploads', 'fullAI', 'receiptScan', 'cloudWrite', 'advancedWidgets', 'headerThemes'];
export const PLUS_FEATURES = ['automation', 'premiumMascots', 'premiumUI'];

// An expired or unknown entitlement never unlocks a feature. This is a UI mirror;
// database policies and API checks enforce remote access independently.
export function effectivePlan(entitlement, now = Date.now()) {
  if (!entitlement?.active || !(Date.parse(entitlement.expiresAt) > now)) return 'free';
  return Object.hasOwn(PLAN_LABELS, entitlement.tier) ? entitlement.tier : 'free';
}
export function canUseFeature(entitlement, feature, now = Date.now()) {
  const plan = effectivePlan(entitlement, now);
  if (PLUS_FEATURES.includes(feature)) return plan === 'pro_plus';
  if (PRO_FEATURES.includes(feature)) return plan === 'pro' || plan === 'pro_plus';
  return false;
}

// A verified, unexpired plan keeps its on-device features in either storage mode.
// Remote writes still require cloud access and independent server authorization.
export function effectiveAccessPlan(entitlement, cloudMode, now = Date.now()) {
  return typeof cloudMode === 'boolean' ? effectivePlan(entitlement, now) : 'free';
}
export function canUseFeatureInMode(entitlement, feature, cloudMode, now = Date.now()) {
  return typeof cloudMode === 'boolean' && (feature !== 'cloudWrite' || cloudMode === true)
    && canUseFeature(entitlement, feature, now);
}
