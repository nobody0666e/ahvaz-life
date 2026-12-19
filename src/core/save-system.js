export const SAVE_KEY = 'ahvaz-life-save-v5';
const LEGACY_KEYS = ['ahvaz-life-save-v4', 'ahvaz-life-save-v3', 'ahvaz-life-save-v2'];
export const DEFAULT_STATE = Object.freeze({
  saveVersion: 5, x: -2550, z: -2600, money: 500000, energy: 100,
  hour: 8, minute: 0, home: false, inCar: false, inMotorcycle: false, food: 2,
  bankBalance: 0, transitWalletBalance: 0, transitCardId: '', transitReceiptSequence: 0, transitTripHistory: Object.freeze([]), transitPass: null, transitPassReceiptSequence: 0, transitPassPurchaseHistory: Object.freeze([]), creditScore: 650, creditHistory: Object.freeze({ onTimePayments: 0, latePayments: 0, consecutiveOnTime: 0, lastPaymentDay: 0, lastDueDay: 0, lastPaymentStatus: 'none' }), mortgageLoan: null, bankLoan: null, bankNotices: Object.freeze([]), homeUtilityDebt: 0, rentalHome: Object.freeze({ active: false, status: 'none', daysRemaining: 0, dailyRent: 180000, rentDebt: 0, deposit: 360000, depositHeld: false, prepaidDays: 0, contractStartDay: 0, renewals: 0, landlordId: 'landlord-mahmoud', landlordName: 'محمود مرادی' }),
  inventory: Object.freeze({ food: 2, water: 2, console: false, laptop: false, pc: false }),
  phone: Object.freeze({ number: '0912-000-0000', carrier: 'ایرانسل (شماره نمایشی)', credit: 20000, dataGb: 5, dataExpiryDay: 30 }),
  job: Object.freeze({ title: 'فروشنده فروشگاه', level: 1, xp: 0 }),
  vehicle: Object.freeze({ owned: false, model: 'خودروی شهری', fuel: 100, motorcycleOwned: false, motorcycleFuel: 100 }),
  relationships: Object.freeze({}), npcMemory: Object.freeze({}), npcChatHistory: Object.freeze({}),
  socialPosts: Object.freeze([]), eventHistory: Object.freeze([]),
  cityDay: 1, activeEvent: null, investedCapital: 0, cityFine: 0,
  lastSimulatedAt: 0,
  cameraMode: 'third', quality: 'High', lastSaved: 0
});
export function createSaveSystem(storage = null) {
  const store = storage || (() => { try { return globalThis.localStorage; } catch { return null; } })();
  function load() {
    try {
      if (!store) return { ...DEFAULT_STATE };
      const raw = store.getItem(SAVE_KEY) || LEGACY_KEYS.map(key => store.getItem(key)).find(Boolean);
      if (!raw) return { ...DEFAULT_STATE, lastSimulatedAt: Date.now() };
      const saved = JSON.parse(raw);
      if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return { ...DEFAULT_STATE, lastSimulatedAt: Date.now() };
      const previousVersion = Math.max(0, Number(saved.saveVersion) || 0);
      const state = { ...DEFAULT_STATE, ...saved, saveVersion: 5 };
      state.inventory = { ...DEFAULT_STATE.inventory, ...(saved.inventory || {}) };
      state.phone = { ...DEFAULT_STATE.phone, ...(saved.phone || {}) };
      state.job = { ...DEFAULT_STATE.job, ...(saved.job || {}) };
      state.vehicle = { ...DEFAULT_STATE.vehicle, ...(saved.vehicle || {}) };
      state.relationships = { ...(saved.relationships || {}) };
      state.npcMemory = { ...(saved.npcMemory || {}) };
      state.npcChatHistory = Object.fromEntries(Object.entries(saved.npcChatHistory || {}).map(([id, messages]) => [id, Array.isArray(messages) ? messages.filter(message => ['user','assistant'].includes(message?.role)).slice(-12) : []]));
      state.socialPosts = Array.isArray(saved.socialPosts) ? saved.socialPosts.slice(-30) : [];
      state.eventHistory = Array.isArray(saved.eventHistory) ? saved.eventHistory.slice(-20) : [];
      state.x = Number.isFinite(Number(state.x)) ? Number(state.x) : 0;
      state.z = Number.isFinite(Number(state.z)) ? Number(state.z) : DEFAULT_STATE.z;
      // The geographic origin is the Karun river corridor, not the playable built-up spawn.
      // Relocate any near-origin save (including v5 saves created by earlier builds) while
      // preserving money, inventory, relationships and all other progress.
      if (Math.hypot(state.x, state.z) < 250) {
        state.x = DEFAULT_STATE.x;
        state.z = DEFAULT_STATE.z;
      }
      state.money = Math.max(0, Number(state.money) || 0);
      state.bankBalance = Math.max(0, Number(state.bankBalance) || 0);
      state.transitWalletBalance = Math.max(0, Math.floor(Number(state.transitWalletBalance) || 0));
      state.transitCardId = typeof state.transitCardId === 'string' && /^AHV-[A-Z0-9]{6,14}$/.test(state.transitCardId) ? state.transitCardId : '';
      state.transitReceiptSequence = Math.max(0, Math.floor(Number(state.transitReceiptSequence) || 0));
      state.transitTripHistory = Array.isArray(state.transitTripHistory) ? state.transitTripHistory.filter(item => item && typeof item.id === 'string' && Number.isFinite(Number(item.timestamp)) && Number.isFinite(Number(item.fare))).slice(-20) : [];
      state.transitPassReceiptSequence = Math.max(0, Math.floor(Number(state.transitPassReceiptSequence) || 0));
      state.transitPassPurchaseHistory = Array.isArray(state.transitPassPurchaseHistory)
        ? state.transitPassPurchaseHistory.filter(item => item && typeof item.id === 'string' && Number.isFinite(Number(item.timestamp)) && Number.isFinite(Number(item.price))).slice(-10)
        : [];
      const pass = saved.transitPass;
      state.transitPass = pass && Number.isFinite(Number(pass.purchasedAtDay)) && Number.isFinite(Number(pass.expiresAtDay)) && Number(pass.expiresAtDay) >= Number(pass.purchasedAtDay)
        ? { purchasedAtDay: Math.max(1, Math.floor(Number(pass.purchasedAtDay))), expiresAtDay: Math.max(1, Math.floor(Number(pass.expiresAtDay))) }
        : null;
      state.energy = Math.max(0, Math.min(100, Number(state.energy) || 0));
      state.cityDay = Math.max(1, Math.floor(Number(state.cityDay) || 1));
      state.lastSimulatedAt = Math.max(0, Number(state.lastSimulatedAt) || Date.now());
      if (!['first', 'third'].includes(state.cameraMode)) state.cameraMode = 'third';
      if (!['Low', 'Medium', 'High', 'Ultra'].includes(state.quality)) state.quality = 'High';
      return state;
    } catch { return { ...DEFAULT_STATE, lastSimulatedAt: Date.now() }; }
  }
  function save(state) {
    try {
      const snapshot = { ...state, saveVersion: 5, lastSaved: Date.now() };
      store.setItem(SAVE_KEY, JSON.stringify(snapshot));
      return { ok: true, savedAt: snapshot.lastSaved };
    } catch (error) {
      return { ok: false, error };
    }
  }
  return Object.freeze({ load, save });
}
