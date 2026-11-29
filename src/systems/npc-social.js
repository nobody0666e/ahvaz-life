// Persistent NPC personality, memory and relationship simulation.
export function createNpcSocialSimulation(citizens, savedState = {}) {
  const pairCooldown = new Map();
  let interactions = 0;
  for (const citizen of citizens) {
    const saved = savedState[citizen.id] || {};
    citizen.social = {
      traits: saved.traits || {
        sociability: 0.25 + citizen.rand() * 0.7,
        friendliness: 0.35 + citizen.rand() * 0.6,
        patience: 0.2 + citizen.rand() * 0.75
      },
      mood: saved.mood || 'calm',
      memories: Array.isArray(saved.memories) ? saved.memories.slice(-12) : [],
      relationships: { ...(saved.relationships || {}) }
    };
  }

  function update(clock = {}) {
    const minute = (Math.max(1, Number(clock.day) || 1) - 1) * 1440
      + (Math.max(0, Number(clock.hour) || 0) * 60)
      + Math.max(0, Number(clock.minute) || 0);
    for (let i = 0; i < citizens.length; i++) {
      const a = citizens[i];
      for (let j = i + 1; j < citizens.length; j++) {
        const b = citizens[j];
        const distance = Math.hypot(a.p.position.x-b.p.position.x, a.p.position.z-b.p.position.z);
        if (distance > 2.35) continue;
        const key = a.id < b.id ? a.id + '|' + b.id : b.id + '|' + a.id;
        const last = pairCooldown.get(key);
        if (last !== undefined && minute-last < 18) continue;
        pairCooldown.set(key, minute);
        const positive = (a.social.traits.friendliness + b.social.traits.friendliness) / 2 > 0.48;
        const sentiment = positive ? 'positive' : 'neutral';
        const change = positive ? 2 : 1;
        a.social.relationships[b.id] = Math.min(100, (a.social.relationships[b.id] || 0) + change);
        b.social.relationships[a.id] = Math.min(100, (b.social.relationships[a.id] || 0) + change);
        a.social.mood = positive ? 'happy' : 'calm';
        b.social.mood = positive ? 'happy' : 'calm';
        a.social.memories.push({ with: b.id, day: clock.day || 1, minute: clock.hour*60+(clock.minute||0), event: 'conversation', sentiment });
        b.social.memories.push({ with: a.id, day: clock.day || 1, minute: clock.hour*60+(clock.minute||0), event: 'conversation', sentiment });
        a.social.memories = a.social.memories.slice(-12);
        b.social.memories = b.social.memories.slice(-12);
        interactions++;
      }
    }
  }

  function snapshot() {
    return Object.fromEntries(citizens.map(citizen => [citizen.id, {
      traits: { ...citizen.social.traits },
      mood: citizen.social.mood,
      memories: citizen.social.memories.slice(-12),
      relationships: { ...citizen.social.relationships }
    }]));
  }

  return { update, snapshot, get interactions() { return interactions; } };
}
