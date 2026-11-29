export const SAVE_KEY = 'ahvaz-life-save-v3';
const LEGACY_KEYS = ['ahvaz-life-save-v2'];
export const DEFAULT_STATE = Object.freeze({
  saveVersion: 3, x: 0, z: 0, money: 500000, energy: 100,
  hour: 8, minute: 0, home: false, inCar: false, food: 2,
  cameraMode: 'third', quality: 'High', lastSaved: 0
});
export function createSaveSystem(storage = null) {
  const store = storage || (() => { try { return globalThis.localStorage; } catch { return null; } })();
  function load() {
    try {
      const raw = store.getItem(SAVE_KEY) || LEGACY_KEYS.map(k => storage.getItem(k)).find(Boolean);
      if (!raw) return { ...DEFAULT_STATE };
      const saved = JSON.parse(raw);
      if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return { ...DEFAULT_STATE };
      const state = { ...DEFAULT_STATE, ...saved, saveVersion: 3 };
      state.x = Number.isFinite(Number(state.x)) ? Number(state.x) : 0;
      state.z = Number.isFinite(Number(state.z)) ? Number(state.z) : 0;
      state.money = Math.max(0, Number(state.money) || 0);
      state.energy = Math.max(0, Math.min(100, Number(state.energy) || 0));
      if (!['first', 'third'].includes(state.cameraMode)) state.cameraMode = 'third';
      if (!['Low', 'Medium', 'High', 'Ultra'].includes(state.quality)) state.quality = 'High';
      return state;
    } catch { return { ...DEFAULT_STATE }; }
  }
  function save(state) {
    try {
      const snapshot = { ...state, saveVersion: 3, lastSaved: Date.now() };
      store.setItem(SAVE_KEY, JSON.stringify(snapshot));
      return { ok: true, savedAt: snapshot.lastSaved };
    } catch (error) {
      return { ok: false, error };
    }
  }
  return Object.freeze({ load, save });
}
