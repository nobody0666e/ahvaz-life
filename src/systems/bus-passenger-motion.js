// Frame-rate-independent pedestrian movement between a bus door and the stop.
export function advanceAhvazPassengerMotion(motion, deltaSeconds) {
  if (!motion || !motion.start || !motion.end) {
    return { x: 0, z: 0, progress: 1, done: true };
  }
  const duration = Number.isFinite(motion.duration) && motion.duration > 0 ? motion.duration : 0.8;
  const delta = Number.isFinite(deltaSeconds) ? Math.max(0, deltaSeconds) : 0;
  motion.elapsed = Math.min(duration, Math.max(0, Number(motion.elapsed) || 0) + delta);
  const linear = motion.elapsed / duration;
  const progress = linear * linear * (3 - 2 * linear);
  return {
    x: motion.start.x + (motion.end.x - motion.start.x) * progress,
    z: motion.start.z + (motion.end.z - motion.start.z) * progress,
    progress: linear,
    done: linear >= 1
  };
}
