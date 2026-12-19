const PHASES = [
  { name: 'doorsOpening', duration: 0.65 },
  { name: 'alighting', duration: 0.8 },
  { name: 'boarding', duration: 1.2 },
  { name: 'doorsClosing', duration: 0.65 }
];
export function createAhvazBusStopService(stopId = null) {
  return { stopId: String(stopId ?? 'stop'), phaseIndex: 0, phaseElapsed: 0, boarded: false, alighted: false, complete: false };
}
export function advanceAhvazBusStopService(service, dt) {
  if (!service || typeof service !== 'object') return { phase: 'complete', doorAmount: 0, boardNow: false, alightNow: false, complete: true };
  const delta = Number.isFinite(dt) ? Math.max(0, Math.min(0.25, dt)) : 0;
  let boardNow = false, alightNow = false;
  service.phaseElapsed += delta;
  while (!service.complete && service.phaseElapsed >= PHASES[service.phaseIndex].duration) {
    service.phaseElapsed -= PHASES[service.phaseIndex].duration;
    service.phaseIndex += 1;
    if (service.phaseIndex >= PHASES.length) { service.complete = true; break; }
    if (PHASES[service.phaseIndex].name === 'alighting' && !service.alighted) alightNow = true;
    if (PHASES[service.phaseIndex].name === 'boarding' && !service.boarded) boardNow = true;
  }
  const phase = service.complete ? 'complete' : PHASES[service.phaseIndex].name;
  let doorAmount = 0;
  if (phase === 'doorsOpening') doorAmount = Math.min(1, service.phaseElapsed / PHASES[0].duration);
  else if (phase === 'alighting' || phase === 'boarding') doorAmount = 1;
  else if (phase === 'doorsClosing') doorAmount = Math.max(0, 1 - service.phaseElapsed / PHASES[3].duration);
  return { phase, doorAmount, boardNow, alightNow, complete: service.complete };
}