// Mapped Ahvaz city-bus service with two vehicles on an OSM road loop.
import { findRoadRoute } from './citizen-ai.js';

export const AHVAZ_BUS_FARE = 5000;
export const AHVAZ_BUS_SPEED = 7.2;

export function getAhvazBusArrivalEstimate({ vehicleDistances = [], stopDistance, totalRouteLength, speed = AHVAZ_BUS_SPEED, dwellSeconds = 0 } = {}) {
  const length = Number(totalRouteLength);
  const target = Number(stopDistance);
  const velocity = Number(speed);
  if (!(length > 0) || !Number.isFinite(target) || !(velocity > 0) || !Number.isFinite(velocity)) return null;
  let best = Infinity;
  for (const vehicle of vehicleDistances) {
    const current = Number(vehicle?.distance);
    const dwell = Math.max(0, Number(vehicle?.dwell) || 0);
    if (!Number.isFinite(current)) continue;
    const remaining = ((target - current) % length + length) % length;
    const eta = (remaining + Math.max(0, Number(dwellSeconds) || 0) + dwell) / velocity;
    best = Math.min(best, eta);
  }
  return Number.isFinite(best) ? Math.ceil(best) : null;
}

export function getAhvazBusServiceState(hour) {
  const normalized = ((Math.floor(Number(hour) || 0) % 24) + 24) % 24;
  const active = normalized >= 5 && normalized < 23;
  return { hour: normalized, active, label: active ? 'سرویس فعال' : 'پایان سرویس' };
}

function nearestRoadNode(point, nodes) {
  let nearest = null;
  let best = Infinity;
  for (const node of nodes || []) {
    const distance = Math.hypot(node.x - point.x, node.z - point.z);
    if (distance < best) { best = distance; nearest = node; }
  }
  return best < 180 ? nearest : null;
}

function createBusModel(THREE, scene, index, materials) {
  const bus = new THREE.Group();
  bus.name = 'AHVAZ_OSM_CITY_BUS_' + (index + 1);
  const body = new THREE.Mesh(new THREE.BoxGeometry(8.2, 2.65, 2.65), materials.body);
  body.position.y = 1.75;
  body.castShadow = true;
  bus.add(body);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(6.7, .32, 2.5), materials.roof);
  roof.position.set(-.15, 3.22, 0);
  bus.add(roof);
  const windows = new THREE.Mesh(new THREE.BoxGeometry(6.3, 1.05, 2.69), materials.glass);
  windows.position.set(-.15, 2.18, 0);
  bus.add(windows);
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(.22, .38, 2.72), materials.trim);
  bumper.position.set(4.12, .92, 0);
  bus.add(bumper);
  for (const x of [-2.7, 2.7]) {
    for (const z of [-1.37, 1.37]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(.48, .48, .22, 12), materials.wheel);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(x, .62, z);
      bus.add(wheel);
    }
  }
  scene.add(bus);
  return bus;
}

export function createAhvazBusTransit({ THREE, scene, stops = [], roadNetwork } = {}) {
  const nodes = roadNetwork?.nodes || [];
  const usable = (stops || [])
    .filter(stop => Number.isFinite(stop.x) && Number.isFinite(stop.z))
    .map(stop => ({ ...stop, node: nearestRoadNode(stop, nodes) }))
    .filter(stop => stop.node);

  const unavailable = reason => ({
    status: 'unavailable',
    reason,
    stopCount: usable.length,
    busCount: 0,
    routeName: 'مسیر در دسترس نیست',
    update() {},
    getBoardingInfo() { return { nearStop: false, canBoard: false }; },
    board() { return { ok: false, message: 'سرویس اتوبوس در دسترس نیست.' }; },
    alight() { return { ok: false, message: 'در اتوبوس نیستی.' }; },
    getPassengerPosition() { return null; },
    getPassengerStatus() { return null; }
  });

  if (!THREE || !scene || usable.length < 2 || nodes.length < 2) return unavailable('stops-or-road-network-missing');

  const center = usable.reduce((sum, stop) => ({
    x: sum.x + stop.x / usable.length,
    z: sum.z + stop.z / usable.length
  }), { x: 0, z: 0 });
  usable.sort((a, b) =>
    Math.atan2(a.z - center.z, a.x - center.x) -
    Math.atan2(b.z - center.z, b.x - center.x)
  );
  const ordered = usable.slice(0, Math.min(usable.length, 18));
  const points = [];
  const stopMarkers = [];
  let routeLength = 0;

  for (let index = 0; index < ordered.length; index++) {
    const from = ordered[index].node;
    const destinationIndex = (index + 1) % ordered.length;
    const to = ordered[destinationIndex].node;
    const route = findRoadRoute(roadNetwork, { x: from.x, z: from.z }, { x: to.x, z: to.z });
    if (route.length < 2) continue;
    const routePoints = route.map(node => ({ x: node.x, z: node.z }));
    if (points.length) {
      const previous = points[points.length - 1];
      if (Math.hypot(previous.x - routePoints[0].x, previous.z - routePoints[0].z) > 1.5) return unavailable('disconnected-road-route');
      routePoints.shift();
    }
    for (const point of routePoints) {
      if (points.length) routeLength += Math.hypot(point.x - points[points.length - 1].x, point.z - points[points.length - 1].z);
      points.push(point);
    }
    if (points.length > 1) stopMarkers.push({
      distance: routeLength,
      stop: ordered[destinationIndex]
    });
  }

  if (points.length < 3 || routeLength < 20 || stopMarkers.length < 2) return unavailable('no-continuous-road-route');

  const segments = [];
  let segmentStart = 0;
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1], b = points[index];
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    if (length <= .01) continue;
    segments.push({ a, b, start: segmentStart, length });
    segmentStart += length;
  }
  const totalLength = segmentStart;
  if (totalLength < 20) return unavailable('route-too-short');

  const locate = distance => {
    const wrapped = ((distance % totalLength) + totalLength) % totalLength;
    const segment = segments.find(item => wrapped <= item.start + item.length) || segments[segments.length - 1];
    const progress = Math.max(0, Math.min(1, (wrapped - segment.start) / segment.length));
    return {
      x: segment.a.x + (segment.b.x - segment.a.x) * progress,
      z: segment.a.z + (segment.b.z - segment.a.z) * progress,
      angle: Math.atan2(segment.b.x - segment.a.x, segment.b.z - segment.a.z)
    };
  };

  const materials = {
    body: new THREE.MeshStandardMaterial({ color: 0xe6b84f, roughness: .72 }),
    roof: new THREE.MeshStandardMaterial({ color: 0xf1d17e, roughness: .8 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x263e50, metalness: .25, roughness: .22 }),
    trim: new THREE.MeshStandardMaterial({ color: 0x303b43 }),
    wheel: new THREE.MeshStandardMaterial({ color: 0x171a1d })
  };
  const vehicles = [0, 1].map(index => {
    const distance = totalLength * index / 2;
    const position = locate(distance);
    const group = createBusModel(THREE, scene, index, materials);
    group.position.set(position.x, 0, position.z);
    group.rotation.y = position.angle;
    return { group, distance, dwell: 0, currentStop: null, nextStop: null };
  });

  const nextMarker = distance => {
    let candidate = null;
    for (const marker of stopMarkers) {
      let targetDistance = marker.distance;
      while (targetDistance <= distance + .001) targetDistance += totalLength;
      if (!candidate || targetDistance < candidate.distance) candidate = { ...marker, distance: targetDistance };
    }
    return candidate;
  };

  let passengerVehicle = null;
  let serviceActive = true;
  for (const vehicle of vehicles) vehicle.nextStop = nextMarker(vehicle.distance);

  function nearestStop(x, z) {
    let result = null;
    for (const stop of usable) {
      const distance = Math.hypot(stop.x - x, stop.z - z);
      if (!result || distance < result.distance) result = { stop, distance };
    }
    return result;
  }

  function getBoardingInfo(x, z, maxDistance = 22) {
    const nearest = nearestStop(x, z);
    if (!nearest || nearest.distance > maxDistance) {
      return { nearStop: false, canBoard: false, distance: nearest?.distance ?? Infinity };
    }
    const waitingVehicle = serviceActive ? vehicles.find(vehicle =>
      vehicle.dwell > 0 &&
      vehicle.currentStop &&
      String(vehicle.currentStop.id) === String(nearest.stop.id) &&
      Math.hypot(vehicle.group.position.x - x, vehicle.group.position.z - z) <= 35
    ) : null;
    return {
      nearStop: true,
      canBoard: Boolean(waitingVehicle && !passengerVehicle),
      stopName: nearest.stop.name || 'ایستگاه اتوبوس',
      distance: nearest.distance,
      busArrived: Boolean(waitingVehicle),
      fare: AHVAZ_BUS_FARE,
      nextBusEtaSeconds: !serviceActive ? null : (waitingVehicle ? 0 : getAhvazBusArrivalEstimate({
        vehicleDistances: vehicles.map(vehicle => ({ distance: vehicle.distance, dwell: vehicle.dwell })),
        stopDistance: stopMarkers.find(marker => String(marker.stop.id) === String(nearest.stop.id))?.distance,
        totalRouteLength: totalLength
      })),
      message: waitingVehicle
        ? 'اتوبوس در ایستگاه حاضر است.'
        : (serviceActive ? 'اتوبوس بعدی هنوز به این ایستگاه نرسیده است.' : 'سرویس اتوبوس در این ساعت فعال نیست.')
    };
  }

  return {
    status: 'ready',
    stopCount: ordered.length,
    busCount: vehicles.length,
    routeName: 'خط حلقه‌ای محلی اهواز · دو دستگاه اتوبوس',
    update(delta, cityHour = 12) {
      const service = getAhvazBusServiceState(cityHour);
      serviceActive = service.active;
      const step = Math.max(0, Math.min(Number(delta) || 0, .05));
      for (const vehicle of vehicles) {
        const passengerOnVehicle = passengerVehicle === vehicle;
        vehicle.group.visible = service.active || passengerOnVehicle;
        if (!service.active && !passengerOnVehicle) continue;
        if (!service.active && passengerOnVehicle && vehicle.dwell > 0 && Number.isFinite(vehicle.dwell)) {
          vehicle.dwell = Infinity;
        }
        if (vehicle.dwell > 0) {
          if (Number.isFinite(vehicle.dwell)) vehicle.dwell = Math.max(0, vehicle.dwell - step);
        } else {
          const marker = vehicle.nextStop || nextMarker(vehicle.distance);
          vehicle.nextStop = marker;
          const proposedDistance = vehicle.distance + 7.2 * step;
          if (marker && proposedDistance >= marker.distance) {
            vehicle.distance = marker.distance;
            vehicle.dwell = 5;
            vehicle.currentStop = marker.stop;
            if (!service.active && passengerOnVehicle) vehicle.dwell = Infinity;
            vehicle.nextStop = nextMarker(vehicle.distance);
          } else {
            vehicle.distance = proposedDistance;
          }
        }
        const position = locate(vehicle.distance);
        vehicle.group.position.set(position.x, 0, position.z);
        vehicle.group.rotation.y = position.angle;
      }
    },
    getBoardingInfo,
    board(x, z) {
      if (passengerVehicle) return { ok: false, message: 'همین حالا داخل اتوبوس هستی.' };
      const info = getBoardingInfo(x, z);
      if (!info.nearStop) return { ok: false, message: 'به ایستگاه اتوبوس نزدیک‌تر شو.' };
      if (!info.canBoard) return { ok: false, message: info.message };
      passengerVehicle = vehicles.find(vehicle =>
        vehicle.dwell > 0 &&
        vehicle.currentStop &&
        String(vehicle.currentStop.id) === String(nearestStop(x, z).stop.id)
      ) || null;
      if (!passengerVehicle) return { ok: false, message: 'اتوبوس از ایستگاه حرکت کرده است.' };
      return { ok: true, fare: AHVAZ_BUS_FARE, stopName: info.stopName };
    },
    alight() {
      if (!passengerVehicle) return { ok: false, message: 'داخل اتوبوس نیستی.' };
      if (passengerVehicle.dwell <= 0 || !passengerVehicle.currentStop) {
        return { ok: false, message: 'برای پیاده شدن تا توقف بعدی صبر کن.' };
      }
      const stop = passengerVehicle.currentStop;
      const position = { x: passengerVehicle.group.position.x + 5, z: passengerVehicle.group.position.z + 4 };
      passengerVehicle = null;
      return { ok: true, x: position.x, z: position.z, stopName: stop.name || 'ایستگاه اتوبوس' };
    },
    getPassengerPosition() {
      if (!passengerVehicle) return null;
      const position = passengerVehicle.group.position;
      return { x: position.x, z: position.z, angle: passengerVehicle.group.rotation.y };
    },
    getPassengerStatus() {
      if (!passengerVehicle) return null;
      return {
        isAtStop: passengerVehicle.dwell > 0,
        stopId: passengerVehicle.currentStop?.id ?? null,
        stopName: passengerVehicle.currentStop?.name || 'ایستگاه بعدی',
        distanceToNextStop: passengerVehicle.nextStop
          ? Math.max(0, passengerVehicle.nextStop.distance - passengerVehicle.distance)
          : 0
      };
    }
  };
}
