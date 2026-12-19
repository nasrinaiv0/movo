// A presentation preference never authorizes a store purchase or remote read.
export type CompanionSettings = {
  companionMode?: unknown;
  companionName?: unknown;
  companionAccent?: unknown;
  mascotPaused?: unknown;
};
export const accents = ['leaf', 'sea', 'clay', 'plum'] as const;
export function displayName(name: unknown) {
  if (typeof name !== 'string') return '';
  return Array.from(name.normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ').trim()).slice(0, 24).join('');
}
export function companionSettings(prefs: CompanionSettings = {}) {
  return {
    enabled: prefs.companionMode === 'studio',
    paused: prefs.mascotPaused === true,
    accent: accents.find(key => key === prefs.companionAccent) || 'leaf',
    name: displayName(prefs.companionName),
  };
}

export type Activity = {
  visible: boolean; foreground: boolean; suspended: boolean;
  paused: boolean; reduced: boolean; lowPower: boolean; saveData: boolean;
};
export function renderMode(activity: Activity) {
  if (!activity.visible || !activity.foreground || activity.suspended) return 'suspended';
  if (activity.paused || activity.reduced || activity.lowPower || activity.saveData) return 'still';
  return 'live';
}
