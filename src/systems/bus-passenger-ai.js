// Lightweight passenger bookkeeping for the procedural city bus.
export const DEFAULT_BUS_PASSENGER_CAPACITY = 30;
const MAX_BUS_PASSENGER_CAPACITY = 100;

export function getBusPassengerCapacity(bus) {
  const configured = Number(bus?.userData?.passengerCapacity);
  return Number.isFinite(configured) && configured > 0
    ? Math.min(MAX_BUS_PASSENGER_CAPACITY, Math.floor(configured))
    : DEFAULT_BUS_PASSENGER_CAPACITY;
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
