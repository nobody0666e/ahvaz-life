// Persistent NPC personality, daily routines, memories and relationships.
function roleRoutine(role, random) {
  const value = String(role || '');
  if (value.includes('دانشجو')) return { workStart: 8, workEnd: 14, secondShiftStart: 0, secondShiftEnd: 0, mealHour: 14, leisureStart: 18, homeHour: 22 };
  if (value.includes('راننده')) return { workStart: 6, workEnd: 11, secondShiftStart: 16, secondShiftEnd: 20, mealHour: 13, leisureStart: 20, homeHour: 23 };
  if (value.includes('پرستار') || value.includes('پزشک')) return { workStart: 7, workEnd: 15, secondShiftStart: 0, secondShiftEnd: 0, mealHour: 15, leisureStart: 18, homeHour: 22 };
  if (value.includes('تعمیرکار ساختمان')) return { workStart: 7, workEnd: 16, secondShiftStart: 0, secondShiftEnd: 0, mealHour: 12, leisureStart: 18, homeHour: 21 };
  if (value.includes('فروشنده') || value.includes('مغازه') || value.includes('کافه')) return { workStart: 9, workEnd: 14, secondShiftStart: 17, secondShiftEnd: 21, mealHour: 14, leisureStart: 21, homeHour: 23 };
  if (value.includes('کارمند') || value.includes('برنامه‌نویس') || value.includes('طراح')) return { workStart: 9, workEnd: 17, secondShiftStart: 0, secondShiftEnd: 0, mealHour: 13, leisureStart: 18, homeHour: 22 };
  const start = 7 + Math.floor(random() * 3);
  const end = 15 + Math.floor(random() * 3);
  return { workStart: start, workEnd: end, secondShiftStart: 0, secondShiftEnd: 0, mealHour: 12 + Math.floor(random() * 3), leisureStart: 17 + Math.floor(random() * 2), homeHour: 21 + Math.floor(random() * 3) };
}

export function getNpcActivity(hour, role = '', routine = {}) {
  const h = Math.max(0, Math.min(23, Math.floor(Number(hour) || 0)));
  const schedule = { workStart: 8, workEnd: 16, secondShiftStart: 0, secondShiftEnd: 0, mealHour: 13, leisureStart: 18, homeHour: 22, ...routine };
  if (h < 6 || h >= schedule.homeHour) return 'home';
  if (h === schedule.mealHour) return 'meal';
  const firstShift = h >= schedule.workStart && h < schedule.workEnd;
  const secondShift = schedule.secondShiftStart > 0 && h >= schedule.secondShiftStart && h < schedule.secondShiftEnd;
  if (firstShift || secondShift) return 'work';
  if (h >= schedule.leisureStart) return 'leisure';
  if (h < schedule.workStart) return 'morning';
  return 'leisure';
}

export function createNpcSocialSimulation(citizens, savedState = {}) {
  const pairCooldown = new Map();
  let interactions = 0;
  let lastProcessedMinute = null;
  const cellSize = 2.6;
  for (const citizen of citizens) {
    const saved = savedState[citizen.id] || {};
    const random = typeof citizen.rand === 'function' ? citizen.rand : Math.random;
    citizen.social = {
      traits: saved.traits || {
        sociability: 0.25 + random() * 0.7,
        friendliness: 0.35 + random() * 0.6,
        patience: 0.2 + random() * 0.75
      },
      routine: saved.routine || roleRoutine(citizen.role, random),
      mood: saved.mood || 'calm',
      moodChangedAt: Number(saved.moodChangedAt) || 0,
      memories: Array.isArray(saved.memories) ? saved.memories.slice(-12) : [],
      relationships: { ...(saved.relationships || {}) }
    };
  }

  function update(clock = {}) {
    const day = Math.max(1, Number(clock.day) || 1);
    const hour = Math.max(0, Number(clock.hour) || 0);
    const minuteOfHour = Math.max(0, Number(clock.minute) || 0);
    const absoluteMinute = (day - 1) * 1440 + hour * 60 + minuteOfHour;
    if (absoluteMinute === lastProcessedMinute) return;
    lastProcessedMinute = absoluteMinute;

    // Spatial hashing avoids comparing every citizen with every other citizen.
    const cells = new Map();
    for (let i = 0; i < citizens.length; i++) {
      const citizen = citizens[i];
      const x = Math.floor(citizen.p.position.x / cellSize);
      const z = Math.floor(citizen.p.position.z / cellSize);
      const key = x + ':' + z;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(i);
    }

    for (let i = 0; i < citizens.length; i++) {
      const a = citizens[i];
      const ax = Math.floor(a.p.position.x / cellSize);
      const az = Math.floor(a.p.position.z / cellSize);
      for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
        for (const j of cells.get((ax + ox) + ':' + (az + oz)) || []) {
          if (j <= i) continue;
          const b = citizens[j];
          if (Math.hypot(a.p.position.x-b.p.position.x, a.p.position.z-b.p.position.z) > 2.35) continue;
          const key = a.id < b.id ? a.id + '|' + b.id : b.id + '|' + a.id;
          const last = pairCooldown.get(key);
          if (last !== undefined && absoluteMinute-last < 18) continue;
          pairCooldown.set(key, absoluteMinute);
          const positive = (a.social.traits.friendliness + b.social.traits.friendliness) / 2 > 0.48;
          const sentiment = positive ? 'positive' : 'neutral';
          const change = positive ? 2 : 1;
          a.social.relationships[b.id] = Math.min(100, (a.social.relationships[b.id] || 0) + change);
          b.social.relationships[a.id] = Math.min(100, (b.social.relationships[a.id] || 0) + change);
          a.social.mood = positive ? 'happy' : 'calm';
          b.social.mood = positive ? 'happy' : 'calm';
          a.social.moodChangedAt = b.social.moodChangedAt = absoluteMinute;
          a.social.memories.push({ with: b.id, day, minute: hour*60+minuteOfHour, event: 'conversation', sentiment });
          b.social.memories.push({ with: a.id, day, minute: hour*60+minuteOfHour, event: 'conversation', sentiment });
          a.social.memories = a.social.memories.slice(-12);
          b.social.memories = b.social.memories.slice(-12);
          interactions++;
        }
      }
    }

    for (const citizen of citizens) {
      if (citizen.social.mood === 'happy' && absoluteMinute - citizen.social.moodChangedAt >= 120) citizen.social.mood = 'calm';
    }
  }

  function snapshot() {
    return Object.fromEntries(citizens.map(citizen => [citizen.id, {
      traits: { ...citizen.social.traits },
      routine: { ...citizen.social.routine },
      mood: citizen.social.mood,
      moodChangedAt: citizen.social.moodChangedAt,
      memories: citizen.social.memories.slice(-12),
      relationships: { ...citizen.social.relationships }
    }]));
  }

  return { update, snapshot, get interactions() { return interactions; } };
}
