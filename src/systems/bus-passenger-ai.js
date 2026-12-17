// Lightweight passenger bookkeeping for the procedural city bus.
export const DEFAULT_BUS_PASSENGER_CAPACITY = 30;
const MAX_BUS_PASSENGER_CAPACITY = 100;

export function getBusPassengerCapacity(bus) {
  const configured = Number(bus?.userData?.passengerCapacity);
  return Number.isFinite(configured) && configured > 0
    ? Math.min(MAX_BUS_PASSENGER_CAPACITY, Math.floor(configured))
    : DEFAULT_BUS_PASSENGER_CAPACITY;
}

export function getAvailableBusBoardingCapacity(capacity, onboardCount = 0, pendingBoardingCount = 0) {
  const safeCapacity = Number.isFinite(Number(capacity))
    ? Math.max(0, Math.min(MAX_BUS_PASSENGER_CAPACITY, Math.floor(Number(capacity))))
    : DEFAULT_BUS_PASSENGER_CAPACITY;
  const occupied = Math.max(0, Math.floor(Number(onboardCount) || 0));
  const pending = Math.max(0, Math.floor(Number(pendingBoardingCount) || 0));
  return Math.max(0, safeCapacity - occupied - pending);
}

export function planPassengerBoarding(citizens, busPosition, passengers = [], capacity = DEFAULT_BUS_PASSENGER_CAPACITY, radius = 7) {
  if (!Number.isFinite(busPosition?.x) || !Number.isFinite(busPosition?.z)) return [];
  const currentPassengers = Array.isArray(passengers) ? passengers : [];
  const safeCapacity = Number.isFinite(Number(capacity)) ? Math.max(0, Math.min(MAX_BUS_PASSENGER_CAPACITY, Math.floor(Number(capacity)))) : DEFAULT_BUS_PASSENGER_CAPACITY;
  const seats = Math.max(0, safeCapacity - currentPassengers.length);
  const boardingRadius = Number.isFinite(Number(radius)) ? Math.max(0, Number(radius)) : 7;
  if (!seats) return [];

  // A passenger already recorded on this bus must never be selected again,
  // even if an external caller temporarily has stale citizen.onBus state.
  const onboard = new Set(currentPassengers.map(passenger => passenger?.citizen).filter(Boolean));
  const considered = new Set();
  return (Array.isArray(citizens) ? citizens : [])
    .filter(citizen => {
      if (!citizen || onboard.has(citizen) || considered.has(citizen) ||
          citizen.onBus === true || citizen.p?.visible === false ||
          !Number.isFinite(citizen.p?.position?.x) || !Number.isFinite(citizen.p?.position?.z)) return false;
      considered.add(citizen);
      return true;
    })
    .map((citizen, index) => ({
      citizen,
      index,
      distance: Math.hypot(citizen.p.position.x - busPosition.x, citizen.p.position.z - busPosition.z)
    }))
    .filter(entry => entry.distance <= boardingRadius)
    .sort((a, b) => a.distance - b.distance || a.index - b.index)
    .slice(0, seats)
    .map(entry => entry.citizen);
}

export function planPassengerAlighting(passengers, stopId) {
  const current = Array.isArray(passengers) ? passengers : [];
  const alighting = current.filter(passenger => String(passenger?.destinationStopId) === String(stopId));
  const remaining = current.filter(passenger => String(passenger?.destinationStopId) !== String(stopId));
  return { alighting, remaining };
}


// Places a pedestrian in a compact, predictable queue behind an OSM stop.
// Queue slots stay inside the bus's 7 m pickup radius.
export function getBusStopQueuePosition(stop, index = 0, options = {}) {
  if (!Number.isFinite(stop?.x) || !Number.isFinite(stop?.z)) return null;
  const slot = Number.isFinite(Number(index)) ? Math.max(0, Math.floor(Number(index))) : 0;
  const spacing = Number.isFinite(options.spacing) ? Math.max(0.6, options.spacing) : 0.95;
  const depth = Number.isFinite(options.depth) ? Math.max(2.5, Math.min(5.5, options.depth)) : 3.8;
  const yaw = Number.isFinite(stop.yaw) ? stop.yaw : 0;
  const lateral = ((slot % 3) - 1) * spacing;
  const row = Math.floor(slot / 3);
  const queueDepth = depth + row * 0.9;
  return {
    x: stop.x + Math.cos(yaw) * lateral + Math.sin(yaw) * queueDepth,
    z: stop.z - Math.sin(yaw) * lateral - Math.cos(yaw) * queueDepth
  };
}


export function getWaitingPassengersAtStop(citizens, stopId) {
  return (Array.isArray(citizens) ? citizens : []).filter(citizen =>
    citizen?.transitState === 'waiting' &&
    String(citizen.transitStopId) === String(stopId) &&
    citizen.onBus !== true
  );
}


export function interpolatePassengerPosition(from, to, progress) {
  if (![from?.x, from?.z, to?.x, to?.z].every(Number.isFinite)) return null;
  const t = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;
  // Smoothstep avoids abrupt starts and stops when a pedestrian enters or exits.
  const eased = t * t * (3 - 2 * t);
  return {
    x: from.x + (to.x - from.x) * eased,
    y: (Number.isFinite(from.y) ? from.y : 0) + ((Number.isFinite(to.y) ? to.y : 0) - (Number.isFinite(from.y) ? from.y : 0)) * eased,
    z: from.z + (to.z - from.z) * eased
  };
}
