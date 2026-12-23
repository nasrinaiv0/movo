import { BADGES, badgeEarned } from './streak';

/*
 * Home-screen app icons from MOVO badges (2026-11-09). A subscriber can switch the MOVO app icon to a badge icon
 * once that badge is unlocked: by keeping the streak for its days, or straight away through the plan (Pro unlocks
 * up to Gold, Pro+ every tier including Platinum; see streak.js badgeByPlan). Without a plan only the standard icon
 * is available. The native name is the iOS alternate icon set in ios/App/App/Assets.xcassets.
 */
export const APP_ICONS = [
  { id: 'default', name: 'MOVO', tone: 'color', bg: '#ffffff', native: null, tier: null },
  { id: 'bronze', name: 'Bronze', tone: 'bronze', bg: '#121213', native: 'AppIcon-Bronze', tier: 'standard' },
  { id: 'silver', name: 'Silver', tone: 'silver', bg: '#121213', native: 'AppIcon-Silver', tier: 'pro' },
  { id: 'gold', name: 'Gold', tone: 'gold', bg: '#121213', native: 'AppIcon-Gold', tier: 'max' },
  { id: 'platinum', name: 'Platinum', tone: 'platinum', bg: '#121213', native: 'AppIcon-Platinum', tier: 'ultra' },
];

// Every icon also ships without the fireworks. The owner console decides which look is current (seasonal_theme
// iconFireworks, lib/appConfigRules.js; missing means fireworks). The website follows it at once. On a phone the person
// switches with one tap (components/AppIconOffer.js): Apple and Google do not let an app do that by itself.
const PLAIN = '-Plain';
export const iconFireworksOn = seasonalTheme => seasonalTheme?.iconFireworks !== false;
/** The name the phone knows an icon by, as Android and iPhone report it. */
export const nativeIconName = (icon, fireworks = true) => fireworks ? icon.native || 'default' : (icon.native || 'AppIcon') + PLAIN;
export const NATIVE_ICON_NAMES = APP_ICONS.flatMap(icon => [nativeIconName(icon), nativeIconName(icon, false)]);
export const iconPicture = (icon, fireworks = true) => (process.env.PUBLIC_URL || '')
  + (icon.id === 'default' && fireworks ? '/icon-192.png' : `/shadow/${icon.tone}${fireworks ? '' : '-plain'}.png`);

/** The icon a browser uses when someone adds MOVO to a home screen. Icons already added stay as they are. */
export function applyWebIcons(fireworks, doc = document) {
  const end = fireworks ? '' : '-plain';
  for (const [rel, file] of [['apple-touch-icon', `apple-touch-icon${end}.png`], ['manifest', `manifest${end}.json`]]) {
    const href = `${process.env.PUBLIC_URL || ''}/${file}`;
    const link = doc.querySelector(`link[rel="${rel}"]`);
    if (link && link.getAttribute('href') !== href) link.setAttribute('href', href);
  }
}

export const appIconById = id => APP_ICONS.find(icon => icon.id === id) || APP_ICONS[0];
export const appIconsAvailable = plan => plan === 'pro' || plan === 'pro_plus';

/** First streak badge of the icon's tier (the one that unlocks it by days). */
export const appIconBadge = icon => BADGES.filter(badge => badge.tier === icon.tier).sort((a, b) => a.days - b.days)[0] || null;

/** Unlocked when the person has a plan and has earned any badge of that tier (by days or through the plan). */
export function appIconUnlocked(icon, streak, plan) {
  if (!icon?.tier) return true;
  if (!appIconsAvailable(plan)) return false;
  return BADGES.some(badge => badge.tier === icon.tier && badgeEarned(badge, streak, plan));
}

/** Why an icon is still locked, for the picker. */
export function appIconLockReason(icon, streak, plan) {
  if (appIconUnlocked(icon, streak, plan)) return null;
  if (!appIconsAvailable(plan)) return { kind: 'plan' };
  return { kind: 'days', days: appIconBadge(icon)?.days || 0 };
}
