// Lightweight passenger bookkeeping for the procedural city bus.
export const DEFAULT_BUS_PASSENGER_CAPACITY = 30;

export function getBusPassengerCapacity(bus) {
  const configured = Number(bus?.userData?.passengerCapacity);
  return Number.isFinite(configured) && configured > 0
    ? Math.floor(configured)
    : DEFAULT_BUS_PASSENGER_CAPACITY;
}

export function planPassengerBoarding(citizens, busPosition, passengers = [], capacity = DEFAULT_BUS_PASSENGER_CAPACITY, radius = 7) {
  if (!Number.isFinite(busPosition?.x) || !Number.isFinite(busPosition?.z)) return [];
  const seats = Math.max(0, Math.floor(capacity) - passengers.length);
  if (!seats) return [];
  return (Array.isArray(citizens) ? citizens : [])
    .filter(citizen => citizen && citizen.onBus !== true && citizen.p?.visible !== false &&
      Number.isFinite(citizen.p?.position?.x) && Number.isFinite(citizen.p?.position?.z))
    .map(citizen => ({
      citizen,
      distance: Math.hypot(citizen.p.position.x - busPosition.x, citizen.p.position.z - busPosition.z)
    }))
    .filter(entry => entry.distance <= radius)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, seats)
    .map(entry => entry.citizen);
}

export function planPassengerAlighting(passengers, stopId) {
  const current = Array.isArray(passengers) ? passengers : [];
  const alighting = current.filter(passenger => String(passenger?.destinationStopId) === String(stopId));
  const remaining = current.filter(passenger => String(passenger?.destinationStopId) !== String(stopId));
  return { alighting, remaining };
}
