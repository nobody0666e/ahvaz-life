// In-game transit wallet. These are fictional gameplay prices, not official fares.
import { getAhvazNeighborhoodAnchor } from '../world/ahvaz-building-data.js';
export const DEFAULT_TRANSIT_FARE = 5000;
export const TRANSIT_WALLET_TOP_UP = 50000;
export const TRANSIT_DISCOUNT_RATE = 0.2;
export const TRANSIT_MONTHLY_PASS_PRICE = 80000;
export const TRANSIT_MONTHLY_PASS_DAYS = 30;
export const TRANSIT_NEIGHBORHOOD_DISCOUNT_RATE = 0.15;
export const TRANSIT_NEIGHBORHOOD_ZONE_RADIUS = 650;

export function getTransitDiscountZone(state = {}, position = state) {
  const x = Number(position?.x), z = Number(position?.z);
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  const districts = ['کیانپارس', 'گلستان', 'زیتون کارمندی', 'امانیه'];
  let nearest = null;
  for (const district of districts) {
    const anchor = getAhvazNeighborhoodAnchor(district);
    if (!anchor) continue;
    const distance = Math.hypot(x - anchor.x, z - anchor.z);
    if (distance <= TRANSIT_NEIGHBORHOOD_ZONE_RADIUS && (!nearest || distance < nearest.distance)) {
      nearest = { district, distance: Math.round(distance), discountRate: TRANSIT_NEIGHBORHOOD_DISCOUNT_RATE };
    }
  }
  return nearest;
}

export function getTransitPassStatus(state = {}, currentDay = state?.cityDay ?? 1) {
  const pass = state?.transitPass;
  const today = Math.max(1, Math.floor(Number(currentDay) || 1));
  const expiresAtDay = Math.floor(Number(pass?.expiresAtDay) || 0);
  return { active: Boolean(pass?.purchasedAtDay && expiresAtDay >= today), purchasedAtDay: Math.max(0, Math.floor(Number(pass?.purchasedAtDay) || 0)), expiresAtDay };
}

export function purchaseTransitMonthlyPass(state, price = TRANSIT_MONTHLY_PASS_PRICE, currentDay = state?.cityDay ?? 1) {
  if (!state || typeof state !== 'object') return { ok: false, message: 'وضعیت بازی در دسترس نیست.' };
  const cost = Number(price);
  const cash = Math.max(0, Math.floor(Number(state.money) || 0));
  const today = Math.max(1, Math.floor(Number(currentDay) || 1));
  if (!Number.isSafeInteger(cost) || cost <= 0) return { ok: false, message: 'قیمت اشتراک معتبر نیست.' };
  if (getTransitPassStatus(state, today).active) return { ok: false, message: 'اشتراک ماهانه هنوز فعال است.' };
  if (cash < cost) return { ok: false, message: 'موجودی نقدی برای خرید اشتراک کافی نیست.' };
  state.money = cash - cost;
  state.transitPass = { purchasedAtDay: today, expiresAtDay: today + TRANSIT_MONTHLY_PASS_DAYS - 1 };
  return { ok: true, price: cost, ...getTransitPassStatus(state, today), message: 'اشتراک ماهانهٔ بازی برای ۳۰ روز فعال شد.' };
}

export function recordTransitPassPurchase(state, purchase, timestamp = Date.now()) {
  if (!state || typeof state !== 'object' || !purchase?.ok) return { ok: false, message: 'رسید اشتراک قابل ثبت نیست.' };
  const sequence = Math.max(0, Math.floor(Number(state.transitPassReceiptSequence) || 0)) + 1;
  state.transitPassReceiptSequence = sequence;
  const receipt = {
    id: 'AP-' + String(sequence).padStart(6, '0'),
    price: Math.max(0, Math.floor(Number(purchase.price) || 0)),
    purchasedAtDay: Math.max(1, Math.floor(Number(purchase.purchasedAtDay) || 1)),
    expiresAtDay: Math.max(1, Math.floor(Number(purchase.expiresAtDay) || 1)),
    timestamp: Math.max(0, Number(timestamp) || Date.now())
  };
  state.transitPassPurchaseHistory = [...(Array.isArray(state.transitPassPurchaseHistory) ? state.transitPassPurchaseHistory : []), receipt].slice(-10);
  return { ok: true, receipt };
}

export function getTransitFare(state = {}, baseFare = DEFAULT_TRANSIT_FARE, position = state) {
  const base = Number.isFinite(Number(baseFare)) ? Math.max(0, Math.floor(Number(baseFare))) : DEFAULT_TRANSIT_FARE;
  const eventDiscount = state?.activeEvent?.id === 'bus-discount';
  const neighborhood = getTransitDiscountZone(state, position);
  const rate = eventDiscount ? TRANSIT_DISCOUNT_RATE : neighborhood?.discountRate || 0;
  return Math.max(0, Math.round(base * (1 - rate)));
}

export function topUpTransitWallet(state, amount = TRANSIT_WALLET_TOP_UP) {
  if (!state || typeof state !== 'object') return { ok: false, message: 'وضعیت بازی در دسترس نیست.' };
  const value = Number(amount);
  const balance = Math.max(0, Math.floor(Number(state.transitWalletBalance) || 0));
  const cash = Math.max(0, Math.floor(Number(state.money) || 0));
  if (!Number.isSafeInteger(value) || value <= 0) return { ok: false, message: 'مبلغ شارژ معتبر نیست.' };
  if (cash < value) return { ok: false, message: 'موجودی نقدی برای شارژ کارت کافی نیست.' };
  if (balance + value > Number.MAX_SAFE_INTEGER) return { ok: false, message: 'موجودی کارت از حد مجاز بیشتر می‌شود.' };
  state.money = cash - value;
  state.transitWalletBalance = balance + value;
  return { ok: true, amount: value, balance: state.transitWalletBalance, message: 'کارت حمل‌ونقل با ' + value.toLocaleString('fa-IR') + ' تومان شارژ شد.' };
}

export function payTransitFare(state, baseFare = DEFAULT_TRANSIT_FARE, currentDay = state?.cityDay ?? 1, position = state) {
  if (!state || typeof state !== 'object') return { ok: false, message: 'وضعیت بازی در دسترس نیست.' };
  if (getTransitPassStatus(state, currentDay).active) return { ok: true, fare: 0, fromWallet: 0, fromCash: 0, walletBalance: Math.max(0, Math.floor(Number(state.transitWalletBalance) || 0)), cashBalance: Math.max(0, Math.floor(Number(state.money) || 0)), passCovered: true };
  const fare = getTransitFare(state, baseFare, position);
  const wallet = Math.max(0, Math.floor(Number(state.transitWalletBalance) || 0));
  const cash = Math.max(0, Math.floor(Number(state.money) || 0));
  if (wallet + cash < fare) return { ok: false, fare, wallet, cash, message: 'موجودی کارت و پول نقد کافی نیست.' };
  const fromWallet = Math.min(wallet, fare);
  const fromCash = fare - fromWallet;
  state.transitWalletBalance = wallet - fromWallet;
  state.money = cash - fromCash;
  return { ok: true, fare, fromWallet, fromCash, walletBalance: state.transitWalletBalance, cashBalance: state.money };
}


export function ensureTransitCardId(state, idFactory = null) {
  if (!state || typeof state !== 'object') return '';
  if (typeof state.transitCardId === 'string' && /^AHV-[A-Z0-9]{6,14}$/.test(state.transitCardId)) return state.transitCardId;
  const generated = typeof idFactory === 'function'
    ? idFactory()
    : (globalThis.crypto?.randomUUID?.() || (Date.now().toString(36) + Math.random().toString(36).slice(2, 10))).replace(/-/g, '').slice(0, 12).toUpperCase();
  state.transitCardId = 'AHV-' + String(generated).replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 12).padEnd(6, '0');
  return state.transitCardId;
}

export function recordTransitTrip(state, { from, to, payment, kind = 'one-way', timestamp = Date.now() } = {}) {
  if (!state || typeof state !== 'object' || !payment?.ok) return { ok: false, message: 'رسید سفر قابل ثبت نیست.' };
  ensureTransitCardId(state);
  const sequence = Math.max(0, Math.floor(Number(state.transitReceiptSequence) || 0)) + 1;
  state.transitReceiptSequence = sequence;
  const clean = value => String(value?.tags?.['name:fa'] || value?.tags?.name || value?.name || 'ایستگاه ثبت‌شده').slice(0, 100);
  const receipt = {
    id: 'AL-' + String(sequence).padStart(6, '0'),
    from: clean(from),
    to: clean(to),
    kind: kind === 'return' ? 'return' : 'one-way',
    fare: Math.max(0, Math.floor(Number(payment.fare) || 0)),
    fromWallet: Math.max(0, Math.floor(Number(payment.fromWallet) || 0)),
    fromCash: Math.max(0, Math.floor(Number(payment.fromCash) || 0)),
    timestamp: Math.max(0, Number(timestamp) || Date.now())
  };
  const history = Array.isArray(state.transitTripHistory) ? state.transitTripHistory : [];
  state.transitTripHistory = [...history, receipt].slice(-20);
  return { ok: true, receipt };
}
