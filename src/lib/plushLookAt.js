// Bounded 2.5D look-at for the existing flat portraits; no saved pointer data.
export function getPlushLookAngles(rect, clientX, clientY) {
  if (!rect || ![rect.left, rect.top, rect.width, rect.height, clientX, clientY].every(Number.isFinite) || rect.width <= 0 || rect.height <= 0) return { pitch: 0, yaw: 0 };
  const clamp = value => Math.max(-1, Math.min(1, value));
  const x = clamp((clientX - rect.left) / rect.width * 2 - 1);
  const y = clamp((clientY - rect.top) / rect.height * 2 - 1);
  return { pitch: y === 0 ? 0 : -y * 8, yaw: x * 10 };
}

export function resetPlushLook(event) {
  if (event.isPrimary === false) return;
  event.currentTarget.style.removeProperty('--plush-look-pitch');
  event.currentTarget.style.removeProperty('--plush-look-yaw');
}

export function trackPlushLook(event) {
  if (event.isPrimary === false) return;
  const target = event.currentTarget;
  const { pitch, yaw } = getPlushLookAngles(target.getBoundingClientRect(), event.clientX, event.clientY);
  target.style.setProperty('--plush-look-pitch', `${pitch.toFixed(2)}deg`);
  target.style.setProperty('--plush-look-yaw', `${yaw.toFixed(2)}deg`);
}
