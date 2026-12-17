// Approximate solar lighting for Ahvaz (31.32° N).
// The game clock is local simulation time; this is a visual model, not an ephemeris.
export const AHVAZ_LATITUDE_DEG = 31.32;

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const smoothstep = (edge0, edge1, value) => {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

function mixHex(a, b, amount) {
  const t = clamp(amount, 0, 1);
  const channel = shift => {
    const av = (a >> shift) & 255;
    const bv = (b >> shift) & 255;
    return Math.round(av + (bv - av) * t);
  };
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

/**
 * Return deterministic solar and lighting conditions for the Ahvaz game world.
 * dayOfYear follows a non-leap 365-day game calendar.
 */
export function getAhvazSolarState({
  hour = 12,
  minute = 0,
  dayOfYear = 172,
  latitude = AHVAZ_LATITUDE_DEG,
  radius = 150
} = {}) {
  const safeHour = Number.isFinite(Number(hour)) ? Number(hour) : 12;
  const safeMinute = Number.isFinite(Number(minute)) ? Number(minute) : 0;
  const safeDay = Number.isFinite(Number(dayOfYear)) ? Number(dayOfYear) : 172;
  const safeLatitude = clamp(Number.isFinite(Number(latitude)) ? Number(latitude) : AHVAZ_LATITUDE_DEG, -89.9, 89.9);
  const safeRadius = Math.max(1, Number.isFinite(Number(radius)) ? Number(radius) : 150);

  const localMinutes = ((safeHour * 60 + safeMinute) % 1440 + 1440) % 1440;
  const decimalHour = localMinutes / 60;
  const normalizedDay = ((Math.floor(safeDay) - 1) % 365 + 365) % 365 + 1;
  const declination = 23.44 * DEG * Math.sin(TAU * (284 + normalizedDay) / 365);
  const latitudeRad = safeLatitude * DEG;
  const hourAngle = (decimalHour - 12) * 15 * DEG;

  const sinAltitude =
    Math.sin(latitudeRad) * Math.sin(declination) +
    Math.cos(latitudeRad) * Math.cos(declination) * Math.cos(hourAngle);
  const altitude = Math.asin(clamp(sinAltitude, -1, 1));
  const altitudeDeg = altitude / DEG;
  const azimuth = Math.atan2(
    Math.sin(hourAngle),
    Math.cos(hourAngle) * Math.sin(latitudeRad) - Math.tan(declination) * Math.cos(latitudeRad)
  ) + Math.PI;
  const azimuthDeg = ((azimuth / DEG) % 360 + 360) % 360;

  const daylight = smoothstep(-8, 24, altitudeDeg);
  const directSun = smoothstep(-2, 16, altitudeDeg);
  const night = 1 - smoothstep(-9, -1, altitudeDeg);
  const goldenHour = smoothstep(-6, 2, altitudeDeg) * (1 - smoothstep(5, 25, altitudeDeg));

  const sunIntensity = 0.08 + 2.32 * directSun;
  const hemisphereIntensity = 0.34 + 1.56 * daylight;
  const daySky = mixHex(0xe8a27a, 0x9db8c3, smoothstep(5, 30, altitudeDeg));
  const skyColor = mixHex(daySky, 0x17263b, night);
  const sunColor = mixHex(0xffa36b, 0xffe8c9, smoothstep(4, 32, altitudeDeg));
  const hemisphereSkyColor = mixHex(mixHex(0xffc7a2, 0xdcecff, daylight), 0x52647e, night);
  const groundColor = mixHex(0x665044, 0x645b48, daylight * (1 - night));

  const horizontal = Math.cos(altitude);
  const sunPosition = Object.freeze({
    x: Math.sin(azimuth) * horizontal * safeRadius,
    y: Math.max(-24, Math.sin(altitude) * safeRadius),
    z: -Math.cos(azimuth) * horizontal * safeRadius
  });

  const heatHaze = directSun * smoothstep(18, 48, altitudeDeg);
  return Object.freeze({
    hour: Math.floor(localMinutes / 60),
    minute: localMinutes % 60,
    dayOfYear: normalizedDay,
    solarAltitudeDeg: altitudeDeg,
    solarAzimuthDeg: azimuthDeg,
    daylight,
    goldenHour,
    heatHaze,
    sunPosition,
    sunIntensity,
    hemisphereIntensity,
    sunColor,
    hemisphereSkyColor,
    groundColor,
    skyColor,
    fogNearScale: 1 + night * 0.08 - heatHaze * 0.025,
    fogFarScale: 1 + night * 0.06 - heatHaze * 0.16
  });
}
