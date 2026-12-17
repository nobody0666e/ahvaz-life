// In-game transit wallet. These are fictional gameplay prices, not official fares.
export const DEFAULT_TRANSIT_FARE = 5000;
export const TRANSIT_WALLET_TOP_UP = 50000;
export const TRANSIT_DISCOUNT_RATE = 0.2;

export function getTransitFare(state = {}, baseFare = DEFAULT_TRANSIT_FARE) {
  const base = Number.isFinite(Number(baseFare)) ? Math.max(0, Math.floor(Number(baseFare))) : DEFAULT_TRANSIT_FARE;
  return state?.activeEvent?.id === 'bus-discount'
    ? Math.max(0, Math.round(base * (1 - TRANSIT_DISCOUNT_RATE)))
    : base;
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

export function payTransitFare(state, baseFare = DEFAULT_TRANSIT_FARE) {
  if (!state || typeof state !== 'object') return { ok: false, message: 'وضعیت بازی در دسترس نیست.' };
  const fare = getTransitFare(state, baseFare);
  const wallet = Math.max(0, Math.floor(Number(state.transitWalletBalance) || 0));
  const cash = Math.max(0, Math.floor(Number(state.money) || 0));
  if (wallet + cash < fare) return { ok: false, fare, wallet, cash, message: 'موجودی کارت و پول نقد کافی نیست.' };
  const fromWallet = Math.min(wallet, fare);
  const fromCash = fare - fromWallet;
  state.transitWalletBalance = wallet - fromWallet;
  state.money = cash - fromCash;
  return { ok: true, fare, fromWallet, fromCash, walletBalance: state.transitWalletBalance, cashBalance: state.money };
}
