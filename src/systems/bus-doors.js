// Frame-rate-independent sliding passenger doors for Ahvaz city buses.
export function advanceAhvazBusDoor(current, target, dt, { durationSeconds = 0.65 } = {}) {
  const amount = Number.isFinite(current) ? Math.max(0, Math.min(1, current)) : 0;
  const goal = target === true || target === 1 ? 1 : 0;
  const delta = Number.isFinite(dt) ? Math.max(0, dt) : 0;
  const duration = Number.isFinite(durationSeconds) && durationSeconds > 0 ? durationSeconds : 0.65;
  const step = delta / duration;
  return goal > amount ? Math.min(goal, amount + step) : Math.max(goal, amount - step);
}

export function getAhvazBusDoorPanelOffset(direction, amount, travel = 0.48) {
  const sign = direction < 0 ? -1 : 1;
  const progress = Number.isFinite(amount) ? Math.max(0, Math.min(1, amount)) : 0;
  const distance = Number.isFinite(travel) ? Math.max(0, travel) : 0.48;
  return sign * progress * distance;
}
