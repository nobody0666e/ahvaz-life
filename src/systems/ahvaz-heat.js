// Lightweight seasonal heat model for the Ahvaz game world.
// This is illustrative gameplay weather, not a live forecast or medical heat index.
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const TAU = Math.PI * 2;

export function getAhvazHeatState({ hour = 12, minute = 0, dayOfYear = 172 } = {}) {
  const safeHour = Number.isFinite(Number(hour)) ? Number(hour) : 12;
  const safeMinute = Number.isFinite(Number(minute)) ? Number(minute) : 0;
  const safeDay = Number.isFinite(Number(dayOfYear)) ? Number(dayOfYear) : 172;
  const localMinutes = ((safeHour * 60 + safeMinute) % 1440 + 1440) % 1440;
  const decimalHour = localMinutes / 60;
  const day = ((Math.floor(safeDay) - 1) % 365 + 365) % 365 + 1;

  // Southern Iran's hot season peaks around late July; winter is mild.
  const seasonalWave = Math.cos(TAU * (day - 200) / 365);
  const dailyMeanC = 25 + 12 * seasonalWave;
  const dailyAmplitudeC = 6 + 2 * Math.max(0, seasonalWave);
  const airTemperatureC = dailyMeanC + dailyAmplitudeC * Math.cos(TAU * (decimalHour - 15) / 24);

  const sunExposure = clamp(Math.sin(Math.PI * (decimalHour - 6) / 14), 0, 1);
  const radiantLoadC = 4.5 * sunExposure;
  const shadeReliefC = 3.5;
  const effectiveShadeReliefC = shadeReliefC * sunExposure;
  const feelsLikeC = airTemperatureC + radiantLoadC;
  // Tree shade only offsets radiant load while sunlight is present.
  const shadedFeelsLikeC = feelsLikeC - effectiveShadeReliefC;
  const heatLevel = feelsLikeC >= 44 ? 'extreme' :
    feelsLikeC >= 39 ? 'high' :
    feelsLikeC >= 33 ? 'elevated' : 'comfortable';
  const weatherIcon = heatLevel === 'extreme' || heatLevel === 'high' ? '☀️' :
    heatLevel === 'elevated' ? '🌤️' : sunExposure < 0.08 ? '🌙' : '☀️';
  const advice = heatLevel === 'extreme' ? 'گرمای بسیار شدید · سایه و آب' :
    heatLevel === 'high' ? 'گرمای شدید · بهتر است در سایه بمانی' :
    heatLevel === 'elevated' ? 'هوای گرم · آب همراه داشته باش' :
    'هوای نسبتاً مطبوع';

  return Object.freeze({
    dayOfYear: day,
    hour: Math.floor(localMinutes / 60),
    minute: localMinutes % 60,
    airTemperatureC: Math.round(airTemperatureC),
    feelsLikeC: Math.round(feelsLikeC),
    shadedFeelsLikeC: Math.round(shadedFeelsLikeC),
    sunExposure,
    shadeReliefC,
    effectiveShadeReliefC,
    heatLevel,
    weatherIcon,
    advice
  });
}
