// Smooth, frame-rate-independent city-bus door motion.
export function advanceAhvazBusDoor(current, target, dt, { durationSeconds = 0.65 } = {}) {
  const amount = Number.isFinite(current) ? Math.max(0, Math.min(1, current)) : 0;
  const goal = target === true || target === 1 ? 1 : 0;
  const delta = Number.isFinite(dt) ? Math.max(0, dt) : 0;
  const duration = Number.isFinite(durationSeconds) && durationSeconds > 0 ? durationSeconds : 0.65;
  const step = delta / duration;
  if (goal > amount) return Math.min(goal, amount + step);
  return Math.max(goal, amount - step);
}
