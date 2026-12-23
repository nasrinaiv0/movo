export type Activity = {
  visible: boolean; foreground: boolean; suspended: boolean;
  paused: boolean; reduced: boolean; lowPower: boolean; saveData: boolean;
};
export function renderMode(activity: Activity) {
  if (!activity.visible || !activity.foreground || activity.suspended) return 'suspended';
  if (activity.paused || activity.reduced || activity.lowPower || activity.saveData) return 'still';
  return 'live';
}
