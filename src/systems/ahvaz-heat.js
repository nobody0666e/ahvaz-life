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

  // A lightweight seasonal humidity and breeze profile adds variety to the phone forecast.
  // These are game-world estimates, not live meteorological observations.
  const humidityWave = 43 - 13 * seasonalWave + 7 * Math.cos(TAU * (decimalHour - 5) / 24);
  const humidityPercent = Math.round(clamp(humidityWave, 12, 88));
  const windSpeedKph = Math.round(clamp(8 + 3 * Math.sin(TAU * (day - 35) / 365) + 2 * Math.sin(TAU * decimalHour / 24), 2, 22));

  const sunExposure = clamp(Math.sin(Math.PI * (decimalHour - 6) / 14), 0, 1);
  const radiantLoadC = 4.5 * sunExposure;
  const humidityLoadC = Math.max(0, humidityPercent - 50) * 0.035;
  const shadeReliefC = 3.5;
  const feelsLikeC = airTemperatureC + radiantLoadC + humidityLoadC;
  const shadedFeelsLikeC = Math.max(airTemperatureC - 1, feelsLikeC - shadeReliefC);
  const heatLevel = feelsLikeC >= 44 ? 'extreme' :
    feelsLikeC >= 39 ? 'high' :
    feelsLikeC >= 33 ? 'elevated' : 'comfortable';
  const weatherIcon = heatLevel === 'extreme' || heatLevel === 'high' ? '☀️' :
    heatLevel === 'elevated' ? '🌤️' : sunExposure < 0.08 ? '🌙' : '☀️';
  const weatherCondition = humidityPercent >= 65 ? 'شرجی' : humidityPercent <= 28 ? 'گرم و خشک' : 'نیمه‌خشک';
  const weatherLabel = 'اهواز · ' + weatherCondition + ' · رطوبت ' + humidityPercent + '٪';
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
    humidityPercent,
    windSpeedKph,
    weatherCondition,
    weatherLabel,
    sunExposure,
    shadeReliefC,
    heatLevel,
    weatherIcon,
    advice
  });
}
