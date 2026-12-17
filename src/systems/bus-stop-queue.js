// Deterministic, per-stop/per-bus passenger queues for mapped Ahvaz bus stops.
const DEFAULT_SPACING = 1.15;
const DEFAULT_MAX_LENGTH = 32;

function queueKey(stopId, busId) {
  return String(stopId) + "::" + String(busId);
}

export function getAhvazBusQueuePosition(stop, index, {
  spacing = DEFAULT_SPACING,
  lateralOffset = 1.35,
  side = 1
} = {}) {
  if (!Number.isFinite(stop?.x) || !Number.isFinite(stop?.z)) return null;
  if (!Number.isInteger(index) || index < 0) return null;
  const yaw = Number.isFinite(stop.yaw) ? stop.yaw : 0;
  const safeSpacing = Number.isFinite(spacing) ? Math.max(0.5, spacing) : DEFAULT_SPACING;
  const safeLateral = Number.isFinite(lateralOffset) ? lateralOffset : 1.35;
  const direction = side < 0 ? -1 : 1;
  const forwardX = Math.sin(yaw), forwardZ = Math.cos(yaw);
  const normalX = Math.cos(yaw), normalZ = -Math.sin(yaw);
  const distance = (index + 1) * safeSpacing;
  return {
    x: stop.x - forwardX * distance + normalX * safeLateral * direction,
    z: stop.z - forwardZ * distance + normalZ * safeLateral * direction
  };
}

export function createAhvazBusStopQueue({
  spacing = DEFAULT_SPACING,
  maxLength = DEFAULT_MAX_LENGTH
} = {}) {
  const safeSpacing = Number.isFinite(spacing) ? Math.max(0.5, spacing) : DEFAULT_SPACING;
  const safeMaxLength = Number.isInteger(maxLength) ? Math.max(1, maxLength) : DEFAULT_MAX_LENGTH;
  const queues = new Map();
  let sequence = 0;

  function getQueue(stopId, busId = 'city') {
    const key = queueKey(stopId, busId);
    if (!queues.has(key)) queues.set(key, []);
    return queues.get(key);
  }

  function enqueue(passengerId, stopId, busId = 'city') {
    if (passengerId == null || stopId == null) return { ok: false, reason: 'invalid-id', position: -1 };
    const queue = getQueue(stopId, busId);
    const existing = queue.findIndex(item => item.passengerId === String(passengerId));
    if (existing >= 0) return { ok: true, added: false, position: existing };
    if (queue.length >= safeMaxLength) return { ok: false, reason: 'full', position: -1 };
    queue.push({ passengerId: String(passengerId), sequence: sequence++ });
    return { ok: true, added: true, position: queue.length - 1 };
  }

  function dequeue(passengerId, stopId, busId = 'city') {
    const queue = getQueue(stopId, busId);
    const index = queue.findIndex(item => item.passengerId === String(passengerId));
    if (index < 0) return { removed: false, position: -1, passengerId: null };
    const [removed] = queue.splice(index, 1);
    return { removed: true, position: index, passengerId: removed.passengerId };
  }

  function positionOf(passengerId, stopId, busId = 'city') {
    return getQueue(stopId, busId).findIndex(item => item.passengerId === String(passengerId));
  }

  function snapshot(stopId, busId = 'city') {
    return getQueue(stopId, busId).map((item, index) => ({
      passengerId: item.passengerId,
      index,
      sequence: item.sequence
    }));
  }

  function clear(stopId, busId = 'city') {
    if (stopId == null) {
      queues.clear();
      return;
    }
    queues.delete(queueKey(stopId, busId));
  }

  return {
    spacing: safeSpacing,
    enqueue,
    dequeue,
    positionOf,
    snapshot,
    clear,
    get size() {
      let total = 0;
      for (const queue of queues.values()) total += queue.length;
      return total;
    }
  };
}
