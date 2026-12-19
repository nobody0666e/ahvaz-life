// Persistent life-simulation systems for AHVAZ LIFE.
export const CITY_NPCS = Object.freeze([
  { id: 'npc-arman', name: 'آرمان', role: 'راننده تاکسی', home: 'کیانپارس' },
  { id: 'npc-hasti', name: 'هستی', role: 'دانشجو', home: 'گلستان' },
  { id: 'npc-reza', name: 'رضا', role: 'فروشنده', home: 'زیتون کارمندی' },
  { id: 'npc-nika', name: 'نیکا', role: 'طراح گرافیک', home: 'کیانپارس' },
  { id: 'npc-sina', name: 'سینا', role: 'تعمیرکار خودرو', home: 'نادری' },
  { id: 'npc-parisa', name: 'پریسا', role: 'پرستار', home: 'گلستان' },
  { id: 'npc-mehran', name: 'مهران', role: 'معلم', home: 'آسیه‌آباد' },
  { id: 'npc-yas', name: 'یاس', role: 'صاحب کافه', home: 'کیانپارس' },
  { id: 'npc-kian', name: 'کیان', role: 'برنامه‌نویس', home: 'منبع آب' },
  { id: 'npc-ronak', name: 'روناک', role: 'عکاس', home: 'گلستان' },
  { id: 'landlord-mahmoud', name: 'محمود مرادی', role: 'صاحب‌خانه و مشاور املاک', home: 'کیانپارس' },
  { id: 'building-repair-hamid', name: 'حمید رضایی', role: 'تعمیرکار ساختمان', home: 'زیتون کارمندی' }
]);

export const CITY_EVENTS = Object.freeze([
  { id: 'market-sale', title: 'جشنواره تخفیف بازار', description: 'فروشگاه‌های محلی برای چند ساعت تخفیف دارند.', duration: 180 },
  { id: 'city-festival', title: 'جشن محلی', description: 'در پارک مرکزی موسیقی و غرفه‌های محلی برپا شده است.', duration: 240 },
  { id: 'roadworks', title: 'عملیات عمرانی', description: 'بخشی از خیابان‌ها شلوغ‌تر از حالت عادی است.', duration: 180 },
  { id: 'bus-discount', title: 'تخفیف حمل‌ونقل عمومی', description: 'هزینه رفت‌وآمد عمومی در شهر کمتر شده است.', duration: 240 },
  { id: 'community-cleanup', title: 'پویش پاکیزگی محله', description: 'شهروندان برای پاکیزگی محله دور هم جمع شده‌اند.', duration: 180 }
]);

export const PROPERTY_CATALOG = Object.freeze({
  rentalApartment: { title: 'آپارتمان اجاره‌ای', district: 'مرکزی', price: 120000000, dailyRent: 250000 },
  retailShop: { title: 'واحد تجاری', district: 'مرکزی', price: 180000000, dailyRent: 420000 },
  officeUnit: { title: 'دفتر اداری', district: 'مرکزی', price: 220000000, dailyRent: 520000 },
  apartment_kianpars: { title: 'آپارتمان مسکونی کیانپارس', district: 'کیانپارس', price: 185000000, dailyRent: 390000 },
  apartment_golestan: { title: 'آپارتمان مسکونی گلستان', district: 'گلستان', price: 125000000, dailyRent: 275000 },
  apartment_zeytoon: { title: 'آپارتمان مسکونی زیتون کارمندی', district: 'زیتون کارمندی', price: 145000000, dailyRent: 310000 },
  apartment_amanieh: { title: 'آپارتمان مسکونی امانیه', district: 'امانیه', price: 165000000, dailyRent: 350000 }
});

export const BUSINESS_CATALOG = Object.freeze({
  cafe: { title: 'کافه محلی', investment: 65000000, dailyProfit: 600000 },
  market: { title: 'فروشگاه مواد غذایی', investment: 90000000, dailyProfit: 850000 },
  repairShop: { title: 'تعمیرگاه خودرو', investment: 70000000, dailyProfit: 650000 }
});

export const SHOP_CATALOG = Object.freeze({
  food: { title: 'خوراکی', price: 25000 },
  water: { title: 'آب آشامیدنی', price: 10000 },
  data: { title: 'بسته اینترنت', price: 50000 },
  home: { title: 'آپارتمان کوچک', price: 85000000 },
  vehicle: { title: 'خودروی شهری', price: 18000000 },
  motorcycle: { title: 'موتورسیکلت شهری', price: 4500000 },
  console: { title: 'کنسول بازی', price: 18000000 },
  laptop: { title: 'لپ‌تاپ', price: 32000000 },
  pc: { title: 'کامپیوتر رومیزی', price: 45000000 }
});

const DEFAULT_PHONE = Object.freeze({
  number: '0912-000-0000',
  carrier: 'ایرانسل (شماره نمایشی)',
  credit: 20000,
  dataGb: 5,
  dataExpiryDay: 30
});

export function createLifeState(input = {}, now = Date.now()) {
  const state = { ...input };
  state.quality = ['Low', 'Medium', 'High', 'Ultra'].includes(state.quality) ? (state.quality === 'High' ? 'Ultra' : state.quality) : 'Ultra';
  // Normalize core player resources before any economy or work operation.
  // Missing values must never turn money/energy arithmetic into NaN.
  const money = Number(state.money);
  const energy = Number(state.energy);
  const food = Number(state.food);
  state.money = Number.isFinite(money) ? Math.max(0, money) : 0;
  state.energy = Number.isFinite(energy) ? Math.max(0, Math.min(100, energy)) : 100;
  state.food = Number.isFinite(food) ? Math.max(0, food) : 0;
  state.bankBalance = Math.max(0, Number(state.bankBalance) || 0);
  state.creditScore = Math.max(300, Math.min(850, Math.floor(Number(state.creditScore) || 650)));
  const creditHistory = state.creditHistory && typeof state.creditHistory === 'object' ? state.creditHistory : {};
  state.creditHistory = {
    onTimePayments: Math.max(0, Math.floor(Number(creditHistory.onTimePayments) || 0)),
    latePayments: Math.max(0, Math.floor(Number(creditHistory.latePayments) || 0)),
    consecutiveOnTime: Math.max(0, Math.floor(Number(creditHistory.consecutiveOnTime) || 0)),
    lastPaymentDay: Math.max(0, Math.floor(Number(creditHistory.lastPaymentDay) || 0)),
    lastDueDay: Math.max(0, Math.floor(Number(creditHistory.lastDueDay) || 0)),
    lastPaymentStatus: ['on-time', 'late'].includes(creditHistory.lastPaymentStatus) ? creditHistory.lastPaymentStatus : 'none'
  };
  const savedMortgage = state.mortgageLoan && typeof state.mortgageLoan === 'object' ? state.mortgageLoan : null;
  state.mortgageLoan = savedMortgage && Number(savedMortgage.remainingPrincipal) > 0
    ? {
        propertyId: String(savedMortgage.propertyId || ''),
        principal: Math.max(0, Math.floor(Number(savedMortgage.principal) || 0)),
        remainingPrincipal: Math.max(0, Math.floor(Number(savedMortgage.remainingPrincipal) || 0)),
        monthlyPayment: Math.max(0, Math.floor(Number(savedMortgage.monthlyPayment) || 0)),
        monthlyInterestRate: Math.max(0, Math.min(0.2, Number(savedMortgage.monthlyInterestRate) || 0.015)),
        remainingPayments: Math.max(1, Math.floor(Number(savedMortgage.remainingPayments) || 1)),
        nextDueDay: Math.max(1, Math.floor(Number(savedMortgage.nextDueDay) || Math.floor(Number(state.cityDay) || 1) + 30)),
        totalInterestPaid: Math.max(0, Math.floor(Number(savedMortgage.totalInterestPaid) || 0)),
        lateFee: Math.max(0, Math.floor(Number(savedMortgage.lateFee) || 0)),
        missedPayments: Math.max(0, Math.floor(Number(savedMortgage.missedPayments) || 0)),
        lastPenaltyDueDay: Math.max(0, Math.floor(Number(savedMortgage.lastPenaltyDueDay) || 0)),
        status: savedMortgage.status === 'overdue' ? 'overdue' : 'active'
      }
    : null;
  const savedBankLoan = state.bankLoan && typeof state.bankLoan === 'object' && Number(state.bankLoan.remainingPrincipal) > 0 ? state.bankLoan : null;
  state.bankLoan = savedBankLoan ? {
    type: savedBankLoan.type === 'business' ? 'business' : 'personal',
    principal: Math.max(0, Math.floor(Number(savedBankLoan.principal) || 0)),
    remainingPrincipal: Math.max(0, Math.floor(Number(savedBankLoan.remainingPrincipal) || 0)),
    monthlyPayment: Math.max(0, Math.floor(Number(savedBankLoan.monthlyPayment) || 0)),
    monthlyInterestRate: Math.max(0, Math.min(0.2, Number(savedBankLoan.monthlyInterestRate) || 0.02)),
    remainingPayments: Math.max(1, Math.floor(Number(savedBankLoan.remainingPayments) || 1)),
    nextDueDay: Math.max(1, Math.floor(Number(savedBankLoan.nextDueDay) || Math.floor(Number(state.cityDay) || 1) + 30)),
    lateFee: Math.max(0, Math.floor(Number(savedBankLoan.lateFee) || 0)),
    missedPayments: Math.max(0, Math.floor(Number(savedBankLoan.missedPayments) || 0)),
    lastPenaltyDueDay: Math.max(0, Math.floor(Number(savedBankLoan.lastPenaltyDueDay) || 0)),
    totalInterestPaid: Math.max(0, Math.floor(Number(savedBankLoan.totalInterestPaid) || 0)),
    security: savedBankLoan.security?.kind === 'property'
      ? { kind: 'property', propertyId: String(savedBankLoan.security.propertyId || ''), propertyTitle: String(savedBankLoan.security.propertyTitle || ''), collateralValue: Math.max(0, Math.floor(Number(savedBankLoan.security.collateralValue) || 0)) }
      : savedBankLoan.security?.kind === 'guarantor'
        ? { kind: 'guarantor', npcId: String(savedBankLoan.security.npcId || ''), npcName: String(savedBankLoan.security.npcName || ''), relationshipAtApproval: Math.max(0, Math.min(100, Math.floor(Number(savedBankLoan.security.relationshipAtApproval) || 0))) }
        : null,
    status: ['overdue', 'defaulted'].includes(savedBankLoan.status) ? savedBankLoan.status : 'active',
    defaultedDay: Math.max(0, Math.floor(Number(savedBankLoan.defaultedDay) || 0)),
    gracePeriodUntilDay: Math.max(0, Math.floor(Number(savedBankLoan.gracePeriodUntilDay) || 0)),
    guarantorClaimed: Boolean(savedBankLoan.guarantorClaimed),
    restructureCount: Math.max(0, Math.min(1, Math.floor(Number(savedBankLoan.restructureCount) || 0)))
  } : null;
  state.bankNotices = Array.isArray(state.bankNotices) ? state.bankNotices.filter(item => item && typeof item === 'object').slice(-30) : [];
  state.homeUtilityDebt = Math.max(0, Number(state.homeUtilityDebt) || 0);
  const rental = state.rentalHome && typeof state.rentalHome === 'object' ? state.rentalHome : {};
  const depositHeld = typeof rental.depositHeld === 'boolean' ? rental.depositHeld : Boolean(rental.active);
  const normalizedLeaseDays = Math.max(0, Math.floor(Number(rental.daysRemaining) || 0));
  const leaseIsActive = Boolean(rental.active) && normalizedLeaseDays > 0;
  state.rentalHome = {
    active: leaseIsActive,
    status: leaseIsActive ? 'active' : (depositHeld ? 'expired' : 'none'),
    daysRemaining: normalizedLeaseDays,
    dailyRent: 180000,
    rentDebt: Math.max(0, Number(rental.rentDebt) || 0),
    deposit: 360000,
    depositHeld,
    prepaidDays: Math.max(0, Math.floor(Number(rental.prepaidDays) || 0)),
    contractStartDay: Math.max(0, Math.floor(Number(rental.contractStartDay) || 0)),
    renewals: Math.max(0, Math.floor(Number(rental.renewals) || 0)),
    landlordId: 'landlord-mahmoud',
    landlordName: 'محمود مرادی'
  };
  state.inventory = { food: 2, water: 2, console: false, laptop: false, pc: false, ...(state.inventory || {}) };
  state.phone = { ...DEFAULT_PHONE, ...(state.phone || {}) };
  state.phone.credit = Math.max(0, Number(state.phone.credit) || 0);
  state.phone.dataGb = Math.max(0, Number(state.phone.dataGb) || 0);
  state.job = { title: 'فروشنده فروشگاه', level: 1, xp: 0, ...(state.job || {}) };
  state.vehicle = { owned: false, model: 'خودروی شهری', fuel: 100, motorcycleOwned: false, motorcycleFuel: 100, ...(state.vehicle || {}) };
  state.vehicle.motorcycleFuel = Math.max(0, Math.min(100, Number(state.vehicle.motorcycleFuel) || 0));
  if (typeof state.vehicle.motorcycleOwned !== 'boolean') state.vehicle.motorcycleOwned = false;
  if (typeof state.inMotorcycle !== 'boolean') state.inMotorcycle = false;
  state.vehicle.fuel = Math.max(0, Math.min(100, Number(state.vehicle.fuel) || 0));
  state.relationships = { ...(state.relationships || {}) };
  state.npcMemory = { ...(state.npcMemory || {}) };
  state.npcChatHistory = Object.fromEntries(Object.entries(state.npcChatHistory || {}).map(([id, messages]) => [id, Array.isArray(messages) ? messages.filter(message => ['user','assistant'].includes(message?.role)).slice(-12) : []]));
  state.socialPosts = Array.isArray(state.socialPosts) ? state.socialPosts.slice(-30) : [];
  state.eventHistory = Array.isArray(state.eventHistory) ? state.eventHistory.slice(-20) : [];
  const savedHour = Number(state.hour), savedMinute = Number(state.minute);
  state.hour = Number.isFinite(savedHour) ? Math.max(0, Math.min(23, Math.floor(savedHour))) : 8;
  state.minute = Number.isFinite(savedMinute) ? Math.max(0, Math.min(59, Math.floor(savedMinute))) : 0;
  state.cityDay = Math.max(1, Math.floor(Number(state.cityDay) || 1));
  state.activeEvent = state.activeEvent && typeof state.activeEvent === 'object' ? { ...state.activeEvent } : null;
  state.investedCapital = Math.max(0, Number(state.investedCapital) || 0);
  state.properties = (Array.isArray(state.properties) ? state.properties : []).map(item => {
    const property = { ...item };
    if (!property.lease || typeof property.lease !== 'object') {
      const occupied = property.occupied !== false;
      property.lease = {
        status: occupied ? 'active' : 'vacant',
        daysRemaining: occupied ? 30 : 0,
        dailyRent: Math.max(0, Number(property.dailyRent) || 0),
        startedDay: Math.max(1, Math.floor(Number(property.purchasedDay) || state.cityDay)),
        renewals: 0
      };
    } else {
      property.lease = {
        status: ['active', 'vacant'].includes(property.lease.status) ? property.lease.status : (property.occupied === false ? 'vacant' : 'active'),
        daysRemaining: Math.max(0, Math.floor(Number(property.lease.daysRemaining) || 0)),
        dailyRent: Math.max(0, Number(property.lease.dailyRent) || Number(property.dailyRent) || 0),
        startedDay: Math.max(1, Math.floor(Number(property.lease.startedDay) || Number(property.purchasedDay) || state.cityDay)),
        renewals: Math.max(0, Math.floor(Number(property.lease.renewals) || 0))
      };
      if (property.lease.daysRemaining === 0) property.lease.status = 'vacant';
    }
    if (property.mapLocation && Number.isFinite(property.mapLocation.x) && Number.isFinite(property.mapLocation.z)) property.mapLocation = { ...property.mapLocation, x: Number(property.mapLocation.x), z: Number(property.mapLocation.z), osmId: String(property.mapLocation.osmId || '') };
    else property.mapLocation = null;
    if (property.unitAssignment && typeof property.unitAssignment === 'object') {
      const listing = property.unitAssignment.listing && typeof property.unitAssignment.listing === 'object' && property.unitAssignment.listing.active === true
        ? { active: true, askingPrice: Math.max(1, Math.floor(Number(property.unitAssignment.listing.askingPrice) || Number(property.price) || 1)), listedDay: Math.max(1, Math.floor(Number(property.unitAssignment.listing.listedDay) || state.cityDay)), offer: property.unitAssignment.listing.offer && typeof property.unitAssignment.listing.offer === 'object' ? { ...property.unitAssignment.listing.offer, amount: Math.max(1, Math.floor(Number(property.unitAssignment.listing.offer.amount) || 1)), status: ['pending','rejected'].includes(property.unitAssignment.listing.offer.status) ? property.unitAssignment.listing.offer.status : 'pending' } : null }
        : null;
      property.unitAssignment = { ...property.unitAssignment, floor: Math.max(1, Math.floor(Number(property.unitAssignment.floor) || 1)), unitNumber: Math.max(1, Math.floor(Number(property.unitAssignment.unitNumber) || 1)), parking: ['assigned','not_listed','unknown'].includes(property.unitAssignment.parking) ? property.unitAssignment.parking : 'unknown', listing };
    }
    else property.unitAssignment = null;
    property.condition = Math.max(0, Math.min(100, Math.floor(Number(property.condition ?? 100) || 0)));
    property.tenantSatisfaction = Math.max(0, Math.min(100, Math.floor(Number(property.tenantSatisfaction ?? 100) || 0)));
    property.wearDays = Math.max(0, Math.floor(Number(property.wearDays) || 0));
    property.occupied = property.lease.status === 'active' && property.lease.daysRemaining > 0;
    if (!property.occupied) { property.tenantId = null; property.tenantName = 'واحد خالی'; }
    return property;
  });
  state.repairHistory = Array.isArray(state.repairHistory) ? state.repairHistory.filter(entry => entry && typeof entry === 'object').slice(-30) : [];
  state.repairJobs = Array.isArray(state.repairJobs) ? state.repairJobs.filter(job => job && typeof job === 'object' && job.status !== 'completed' && job.status !== 'cancelled').map(job => ({ ...job, status: ['travelling', 'working'].includes(job.status) ? job.status : 'travelling', startedAt: Math.max(0, Number(job.startedAt) || 0), arrivalAt: Math.max(0, Number(job.arrivalAt) || 0), finishAt: Math.max(0, Number(job.finishAt) || 0), cost: Math.max(0, Number(job.cost) || 0), conditionBefore: Math.max(0, Math.min(100, Number(job.conditionBefore) || 0)) })) : [];
  state.businesses = Array.isArray(state.businesses) ? state.businesses : [];
  state.economyIncome = Math.max(0, Number(state.economyIncome) || 0);
  state.cityFine = Math.max(0, Number(state.cityFine) || 0);
  state.lastSimulatedAt = Math.max(0, Number(state.lastSimulatedAt) || now);
  if (typeof state.home !== 'boolean') state.home = false;
  if (typeof state.inCar !== 'boolean') state.inCar = false;
  if (typeof state.inMotorcycle !== 'boolean') state.inMotorcycle = false;
  return state;
}

function propertyRentRate(property) {
  const condition = Math.max(0, Math.min(100, Number(property.condition ?? 100)));
  return condition >= 80 ? 1 : 0.5 + condition / 160;
}

function startCityEvent(state, random) {
  const event = CITY_EVENTS[Math.floor(random() * CITY_EVENTS.length)];
  state.activeEvent = { ...event, remainingMinutes: event.duration, startedDay: state.cityDay };
  state.eventHistory.push({ id: event.id, title: event.title, day: state.cityDay });
  state.eventHistory = state.eventHistory.slice(-20);
  return state.activeEvent;
}

export function advanceCityMinutes(state, minutes, random = Math.random) {
  Object.assign(state, createLifeState(state));
  const amount = Math.max(0, Math.floor(Number(minutes) || 0));
  if (!amount) return null;
  const start = (state.cityDay - 1) * 1440 + state.hour * 60 + state.minute;
  const end = start + amount;
  const daysPassed = Math.floor(end / 1440) - Math.floor(start / 1440);
  state.cityDay = Math.floor(end / 1440) + 1;
  if (state.mortgageLoan && state.cityDay >= state.mortgageLoan.nextDueDay) {
    const loan = state.mortgageLoan;
    loan.status = 'overdue';
    if (state.cityDay >= loan.nextDueDay + 7 && loan.lastPenaltyDueDay !== loan.nextDueDay) {
      loan.lateFee += Math.max(1000, Math.round(loan.monthlyPayment * 0.05));
      loan.missedPayments += 1;
      loan.lastPenaltyDueDay = loan.nextDueDay;
      state.creditScore = Math.max(300, state.creditScore - 30);
    }
  }
  if (state.bankLoan && state.bankLoan.status !== 'defaulted' && state.cityDay >= state.bankLoan.nextDueDay) {
    const loan = state.bankLoan;
    loan.status = 'overdue';
    if (state.cityDay >= loan.nextDueDay + 7) {
      const latestPenaltyDueDay = loan.nextDueDay + Math.floor((state.cityDay - loan.nextDueDay - 7) / 30) * 30;
      while (loan.lastPenaltyDueDay < latestPenaltyDueDay) {
        loan.lastPenaltyDueDay = loan.lastPenaltyDueDay ? loan.lastPenaltyDueDay + 30 : loan.nextDueDay;
        loan.lateFee += Math.max(1000, Math.round(loan.monthlyPayment * 0.05));
        loan.missedPayments += 1;
        state.creditScore = Math.max(300, state.creditScore - 25);
      }
      if (loan.missedPayments >= 3 && loan.status !== 'defaulted') {
        loan.status = 'defaulted';
        loan.defaultedDay = state.cityDay;
        loan.gracePeriodUntilDay = state.cityDay + 14;
        if (loan.security?.kind === 'guarantor' && !loan.guarantorClaimed) {
          const relationship = Math.max(0, Number(state.relationships[loan.security.npcId]) || 0);
          state.relationships[loan.security.npcId] = Math.max(0, relationship - 15);
          loan.guarantorClaimed = true;
          state.bankNotices.push({ id: 'guarantor-claim-' + loan.defaultedDay, day: state.cityDay, type: 'guarantor-claim', message: 'وام پس از سه قسط معوق وارد نکول شد؛ به ضامن ' + loan.security.npcName + ' اخطار مطالبه ضمانت ارسال شد و رابطه اجتماعی کاهش یافت.' });
        } else {
          state.bankNotices.push({ id: 'loan-default-' + loan.defaultedDay, day: state.cityDay, type: 'default', message: 'وام بانکی پس از سه قسط معوق وارد نکول شد. تا روز ' + loan.gracePeriodUntilDay + ' برای تسویه فرصت داری؛ پس از آن وثیقهٔ ملکی فقط با اقدام صریح قابل واگذاری است.' });
        }
      }
    }
  }
  const clock = end % 1440;
  state.hour = Math.floor(clock / 60);
  state.minute = clock % 60;
  if (daysPassed > 0 && state.bankBalance > 0) {
    state.bankBalance = Math.round(state.bankBalance * Math.pow(1.002, daysPassed));
  }
  if (daysPassed > 0) {
    const lease = state.rentalHome;
    const leasedDays = lease.active ? Math.min(daysPassed, lease.daysRemaining) : 0;
    const occupiedDays = state.home ? daysPassed : leasedDays;
    if (occupiedDays > 0) state.homeUtilityDebt += 35000 * occupiedDays;
    if (leasedDays > 0) {
      const prepaidUsed = Math.min(leasedDays, lease.prepaidDays);
      lease.prepaidDays -= prepaidUsed;
      lease.rentDebt += lease.dailyRent * (leasedDays - prepaidUsed);
      lease.daysRemaining = Math.max(0, lease.daysRemaining - daysPassed);
      if (lease.daysRemaining === 0) {
        lease.active = false;
        lease.status = 'expired';
      }
    }
    let propertyIncome = 0;
    for (const item of state.properties) {
      item.wearDays = (Number(item.wearDays) || 0) + daysPassed;
      const wearPoints = Math.floor(item.wearDays / 7);
      if (wearPoints > 0) {
        item.condition = Math.max(0, (Number(item.condition) || 0) - wearPoints);
        item.wearDays %= 7;
      }
      const lease = item.lease;
      if (!lease || lease.status !== 'active' || lease.daysRemaining <= 0 || item.occupied === false) continue;
      if (item.condition < 60) item.tenantSatisfaction = Math.max(0, item.tenantSatisfaction - 2 * daysPassed);
      else if (item.condition >= 90) item.tenantSatisfaction = Math.min(100, item.tenantSatisfaction + daysPassed);
      const paidDays = Math.min(daysPassed, lease.daysRemaining);
      const baseRent = Math.max(0, Number(lease.dailyRent) || Number(item.dailyRent) || 0);
      propertyIncome += Math.floor(baseRent * propertyRentRate(item)) * paidDays;
      lease.daysRemaining -= paidDays;
      if (lease.daysRemaining <= 0) {
        lease.daysRemaining = 0;
        lease.status = 'vacant';
        item.occupied = false;
        item.tenantId = null;
        item.tenantName = 'واحد خالی';
      }
    }
    const businessIncome = state.businesses.reduce((sum, item) => sum + Math.max(0, Number(item.dailyProfit) || 0), 0);
    const income = propertyIncome + businessIncome * daysPassed;
    state.money += income;
    state.economyIncome += income;
  }
  const absoluteEnd = end;
  for (const job of [...state.repairJobs]) {
    const property = state.properties.find(item => item.id === job.propertyId);
    if (!property) { state.repairJobs = state.repairJobs.filter(item => item.id !== job.id); continue; }
    if (absoluteEnd >= job.finishAt) {
      property.condition = 100;
      property.wearDays = 0;
      property.tenantSatisfaction = Math.min(100, Math.max(0, Number(property.tenantSatisfaction ?? 100)) + 15);
      state.repairHistory.push({ propertyId: property.id, propertyTitle: property.title, day: state.cityDay, method: 'technician', technicianId: job.technicianId, technicianName: job.technicianName, conditionBefore: job.conditionBefore, conditionAfter: 100, cost: job.cost });
      state.repairHistory = state.repairHistory.slice(-30);
      state.repairJobs = state.repairJobs.filter(item => item.id !== job.id);
    } else {
      job.status = absoluteEnd >= job.arrivalAt ? 'working' : 'travelling';
    }
  }
  let newEvent = null;
  const crossedHours = Math.floor(end / 60) - Math.floor(start / 60);
  for (let i = 0; i < crossedHours; i++) {
    if (state.activeEvent) {
      state.activeEvent.remainingMinutes -= 60;
      if (state.activeEvent.remainingMinutes <= 0) state.activeEvent = null;
    }
    if (!state.activeEvent && random() < 0.16) newEvent = startCityEvent(state, random);
  }
  return newEvent;
}

export function simulateOfflineProgress(state, now = Date.now()) {
  Object.assign(state, createLifeState(state, now));
  const last = Number(state.lastSimulatedAt) || now;
  const elapsed = Math.max(0, Math.min(8 * 60 * 60 * 1000, now - last));
  const minutes = Math.floor(elapsed / 60000);
  if (minutes > 0) advanceCityMinutes(state, minutes);
  state.lastSimulatedAt = now;
  return minutes;
}

export function performWork(state) {
  Object.assign(state, createLifeState(state));
  if (state.energy < 20) return { ok: false, message: 'انرژی کافی نداری؛ کمی استراحت کن.' };
  const wage = 180000 + Math.max(0, state.job.level - 1) * 15000;
  state.money += wage;
  state.energy = Math.max(0, state.energy - 20);
  state.job.xp += 1;
  if (state.job.xp >= 5) {
    state.job.level += 1;
    state.job.xp = 0;
  }
  advanceCityMinutes(state, 30, () => 1);
  return { ok: true, wage, message: 'شیفت کاری تمام شد؛ ' + wage.toLocaleString('fa-IR') + ' تومان دریافت کردی.' };
}

export function purchaseItem(state, itemId) {
  Object.assign(state, createLifeState(state));
  const item = SHOP_CATALOG[itemId];
  if (!item) return { ok: false, message: 'این کالا در فروشگاه موجود نیست.' };
  if (itemId === 'home' && state.home) return { ok: false, message: 'از قبل خانه داری.' };
  if (itemId === 'home' && (state.rentalHome.active || state.rentalHome.depositHeld || state.rentalHome.rentDebt > 0 || state.homeUtilityDebt > 0)) return { ok: false, message: 'پیش از خرید خانه، قرارداد اجاره و بدهی‌های قبلی را تسویه و تحویل بده.' };
  if (itemId === 'vehicle' && state.vehicle.owned) return { ok: false, message: 'از قبل خودرو داری.' };
  if (itemId === 'motorcycle' && state.vehicle.motorcycleOwned) return { ok: false, message: 'از قبل موتورسیکلت داری.' };
  const discount = state.activeEvent?.id === 'market-sale' && ['food', 'water'].includes(itemId) ? 0.8 : 1;
  const price = Math.round(item.price * discount);
  if (state.money < price) return { ok: false, message: 'موجودی نقدی برای خرید کافی نیست.' };
  state.money -= price;
  if (itemId === 'food') { state.food = (Number(state.food) || 0) + 1; state.inventory.food += 1; }
  if (itemId === 'water') state.inventory.water += 1;
  if (itemId === 'data') { state.phone.dataGb += 10; state.phone.dataExpiryDay = state.cityDay + 30; }
  if (itemId === 'home') state.home = true;
  if (itemId === 'vehicle') state.vehicle.owned = true;
  if (itemId === 'motorcycle') { state.vehicle.motorcycleOwned = true; state.vehicle.motorcycleFuel = 100; }
  if (itemId === 'console') state.inventory.console = true;
  if (itemId === 'laptop') state.inventory.laptop = true;
  if (itemId === 'pc') state.inventory.pc = true;
  return { ok: true, price, message: item.title + ' خریداری شد.' };
}


export const LANDLORD_NPC = Object.freeze({
  id: 'landlord-mahmoud',
  name: 'محمود مرادی',
  role: 'صاحب‌خانه و مدیر املاک',
  home: 'کیانپارس'
});

export function rentHome(state) {
  Object.assign(state, createLifeState(state));
  const lease = state.rentalHome;
  if (state.home) return { ok: false, message: 'خانهٔ شخصی داری؛ نیازی به اجاره نیست.' };
  if (lease.active || lease.depositHeld) return { ok: false, message: 'ابتدا قرارداد قبلی را تسویه و خانه را تحویل بده.' };
  if (lease.rentDebt > 0 || state.homeUtilityDebt > 0) return { ok: false, message: 'ابتدا بدهی اجاره و قبض قبلی را تسویه کن.' };
  if (state.money < lease.deposit) return { ok: false, message: 'برای ودیعهٔ ۳۶۰٬۰۰۰ تومانی موجودی کافی نیست.' };
  state.money -= lease.deposit;
  Object.assign(lease, {
    active: true, status: 'active', daysRemaining: 30,
    rentDebt: 0, depositHeld: true, prepaidDays: 0,
    contractStartDay: state.cityDay, renewals: 0
  });
  return { ok: true, message: 'قرارداد ۳۰ روزه با محمود مرادی فعال شد. ودیعه ثبت شد و اجاره روزانه ۱۸۰٬۰۰۰ تومان است.' };
}

export function renewRentalHome(state) {
  Object.assign(state, createLifeState(state));
  const lease = state.rentalHome;
  if (!lease.active) return { ok: false, message: 'قرارداد فعالی برای تمدید وجود ندارد.' };
  if (lease.daysRemaining > 7) return { ok: false, message: 'تمدید قرارداد از ۷ روز پایانی امکان‌پذیر است.' };
  lease.daysRemaining += 30;
  lease.renewals += 1;
  return { ok: true, message: 'قرارداد با محمود مرادی ۳۰ روز تمدید شد.' };
}

export function vacateRentalHome(state) {
  Object.assign(state, createLifeState(state));
  const lease = state.rentalHome;
  if (!lease.depositHeld) return { ok: false, message: 'ودیعه‌ای برای بازپرداخت یا خانه‌ای برای تحویل وجود ندارد.' };
  if (lease.active) return { ok: false, message: 'قرارداد هنوز معتبر است؛ تحویل خانه پس از پایان قرارداد ممکن می‌شود.' };
  const totalDebt = lease.rentDebt + state.homeUtilityDebt;
  if (totalDebt > 0) return { ok: false, message: 'برای تحویل خانه ابتدا ' + totalDebt.toLocaleString('fa-IR') + ' تومان اجاره و قبض را تسویه کن.' };
  const refund = lease.deposit;
  state.money += refund;
  state.rentalHome = {
    active: false, status: 'none', daysRemaining: 0, dailyRent: 180000,
    rentDebt: 0, deposit: 360000, depositHeld: false, prepaidDays: 0,
    contractStartDay: 0, renewals: 0, landlordId: LANDLORD_NPC.id, landlordName: LANDLORD_NPC.name
  };
  return { ok: true, refund, message: 'خانه به محمود مرادی تحویل شد و ودیعهٔ ' + refund.toLocaleString('fa-IR') + ' تومان بازگشت.' };
}

export function getRentalHomeSummary(state) {
  Object.assign(state, createLifeState(state));
  const lease = state.rentalHome;
  const warnings = [];
  if (lease.active && lease.daysRemaining <= 7) warnings.push('اخطار صاحب‌خانه: فقط ' + lease.daysRemaining + ' روز تا پایان قرارداد باقی مانده است.');
  if (lease.rentDebt > 0) warnings.push('اجارهٔ معوق: ' + lease.rentDebt.toLocaleString('fa-IR') + ' تومان.');
  if (state.homeUtilityDebt > 0) warnings.push('قبض خدمات پرداخت‌نشده: ' + state.homeUtilityDebt.toLocaleString('fa-IR') + ' تومان.');
  if (!lease.active && lease.depositHeld) warnings.push('قرارداد پایان یافته؛ پس از تسویه بدهی‌ها خانه را تحویل بده و ودیعه را پس بگیر.');
  return {
    landlord: LANDLORD_NPC,
    active: lease.active,
    status: state.home ? 'مالک خانه' : lease.active ? 'قرارداد فعال' : lease.depositHeld ? 'قرارداد پایان‌یافته' : 'بدون قرارداد',
    daysRemaining: lease.daysRemaining,
    dailyRent: lease.dailyRent,
    rentDebt: lease.rentDebt,
    utilityDebt: state.homeUtilityDebt,
    deposit: lease.deposit,
    depositHeld: lease.depositHeld,
    renewals: lease.renewals,
    warnings
  };
}

export function payHomeRent(state, amount = state.rentalHome?.rentDebt) {
  Object.assign(state, createLifeState(state));
  const lease = state.rentalHome;
  const value = Math.floor(Number(amount) || 0);
  if (value <= 0 || value > lease.rentDebt) return { ok: false, message: 'مبلغ اجارهٔ معوق معتبر نیست.' };
  if (state.money < value) return { ok: false, message: 'موجودی نقدی برای پرداخت اجاره کافی نیست.' };
  state.money -= value;
  lease.rentDebt -= value;
  return { ok: true, paid: value, remaining: lease.rentDebt, message: value.toLocaleString('fa-IR') + ' تومان اجاره پرداخت شد.' };
}

export function payHomeUtilities(state, amount = state.homeUtilityDebt) {
  Object.assign(state, createLifeState(state));
  if (!state.home && !state.rentalHome.active && state.homeUtilityDebt <= 0) return { ok: false, message: 'برای پرداخت قبض، ابتدا باید خانه داشته باشی.' };
  const value = Math.floor(Number(amount) || 0);
  if (value <= 0 || value > state.homeUtilityDebt) return { ok: false, message: 'مبلغ قبض معتبر نیست.' };
  if (state.money < value) return { ok: false, message: 'موجودی نقدی برای پرداخت قبض کافی نیست.' };
  state.money -= value;
  state.homeUtilityDebt -= value;
  return { ok: true, paid: value, remaining: state.homeUtilityDebt, message: value.toLocaleString('fa-IR') + ' تومان قبض خدمات خانه پرداخت شد.' };
}

export function restAtHome(state) {
  Object.assign(state, createLifeState(state));
  if (!state.home && !state.rentalHome.active) return { ok: false, message: 'برای استراحت کامل باید خانه بخری یا اجاره کنی.' };
  state.energy = 100;
  advanceCityMinutes(state, 8 * 60, () => 1);
  return { ok: true, message: 'در خانه استراحت کردی؛ انرژی کامل شد.' };
}

export function depositBank(state, amount) {
  Object.assign(state, createLifeState(state));
  const value = Math.floor(Number(amount) || 0);
  if (value <= 0 || state.money < value) return { ok: false, message: 'مبلغ واریز معتبر نیست یا پول نقد کافی نداری.' };
  state.money -= value;
  state.bankBalance += value;
  return { ok: true, message: value.toLocaleString('fa-IR') + ' تومان به حساب بانکی منتقل شد.' };
}

export function withdrawBank(state, amount) {
  Object.assign(state, createLifeState(state));
  const value = Math.floor(Number(amount) || 0);
  if (value <= 0 || state.bankBalance < value) return { ok: false, message: 'موجودی حساب برای برداشت کافی نیست.' };
  state.bankBalance -= value;
  state.money += value;
  return { ok: true, message: value.toLocaleString('fa-IR') + ' تومان برداشت شد.' };
}

function recordCreditPayment(state, wasLate, dueDay) {
  const history = state.creditHistory || (state.creditHistory = {
    onTimePayments: 0, latePayments: 0, consecutiveOnTime: 0,
    lastPaymentDay: 0, lastDueDay: 0, lastPaymentStatus: 'none'
  });
  if (wasLate) {
    history.latePayments += 1;
    history.consecutiveOnTime = 0;
    history.lastPaymentStatus = 'late';
  } else {
    history.onTimePayments += 1;
    history.consecutiveOnTime += 1;
    history.lastPaymentStatus = 'on-time';
  }
  history.lastPaymentDay = Math.max(0, Math.floor(Number(state.cityDay) || 0));
  history.lastDueDay = Math.max(0, Math.floor(Number(dueDay) || 0));
}

export function getBankCustomerTier(state = {}) {
  const score = Math.max(300, Math.min(850, Math.floor(Number(state.creditScore) || 650)));
  const streak = Math.max(0, Math.floor(Number(state.creditHistory?.consecutiveOnTime) || 0));
  if (score >= 800 && streak >= 12) return { id: 'diamond', label: 'الماس', discountRate: 0.005, score, streak, description: 'بالاترین سطح خوش‌حسابی؛ بیشترین تخفیف نرخ سود.' };
  if (score >= 740 && streak >= 9) return { id: 'platinum', label: 'پلاتینیوم', discountRate: 0.0035, score, streak, description: 'مشتری ممتاز با سابقه پرداخت پایدار.' };
  if (score >= 700 && streak >= 6) return { id: 'gold', label: 'طلایی', discountRate: 0.002, score, streak, description: 'دسترسی به نرخ سود ترجیحی.' };
  if (score >= 660 && streak >= 3) return { id: 'silver', label: 'نقره‌ای', discountRate: 0.001, score, streak, description: 'شروع دریافت تخفیف خوش‌حسابی.' };
  return { id: 'standard', label: 'عادی', discountRate: 0, score, streak, description: 'با پرداخت به‌موقع اقساط، رتبه بانکی ارتقا پیدا می‌کند.' };
}

function mortgagePaymentFor(principal, monthlyRate, payments) {
  if (monthlyRate <= 0) return Math.ceil(principal / payments);
  return Math.ceil(principal * monthlyRate / (1 - Math.pow(1 + monthlyRate, -payments)));
}

export function purchasePropertyWithMortgage(state, propertyId, downPayment = null) {
  Object.assign(state, createLifeState(state));
  const property = PROPERTY_CATALOG[propertyId];
  if (!property || !String(propertyId).startsWith('apartment_')) return { ok: false, message: 'وام مسکن فقط برای آپارتمان‌های مسکونی محله‌ای فعال است.' };
  if (state.mortgageLoan) return { ok: false, message: 'تا زمان تسویه وام فعلی، وام مسکن جدید پرداخت نمی‌شود.' };
  if (state.creditScore < 600) return { ok: false, message: 'امتیاز اعتباری برای دریافت وام کافی نیست؛ حداقل امتیاز لازم ۶۰۰ است.' };
  if (state.properties.some(item => item.id === propertyId)) return { ok: false, message: 'این آپارتمان را قبلاً خریده‌ای.' };
  const minimumDown = Math.ceil(property.price * 0.30);
  const paidDown = downPayment == null ? minimumDown : Math.floor(Number(downPayment));
  if (!Number.isFinite(paidDown) || paidDown < minimumDown || paidDown >= property.price) return { ok: false, message: 'پیش‌پرداخت باید حداقل ۳۰٪ قیمت ملک و کمتر از کل قیمت باشد.' };
  if (state.money + state.bankBalance < paidDown) return { ok: false, message: 'موجودی نقدی و بانکی برای پیش‌پرداخت کافی نیست.' };
  const principal = property.price - paidDown;
  const bankTopUp = Math.max(0, property.price - (state.money + principal));
  if (bankTopUp > state.bankBalance) return { ok: false, message: 'موجودی برای تکمیل پیش‌پرداخت کافی نیست.' };
  if (bankTopUp > 0) { state.bankBalance -= bankTopUp; state.money += bankTopUp; }
  state.money += principal;
  const purchase = purchaseProperty(state, propertyId);
  if (!purchase.ok) { state.money -= principal + bankTopUp; state.bankBalance += bankTopUp; return purchase; }
  const monthlyInterestRate = Math.max(0.01, Math.round((0.015 - getBankCustomerTier(state).discountRate) * 10000) / 10000);
  const termMonths = 12;
  const monthlyPayment = mortgagePaymentFor(principal, monthlyInterestRate, termMonths);
  state.mortgageLoan = {
    propertyId,
    principal,
    remainingPrincipal: principal,
    monthlyPayment,
    monthlyInterestRate,
    remainingPayments: termMonths,
    nextDueDay: state.cityDay + 30,
    totalInterestPaid: 0,
    status: 'active'
  };
  return {
    ok: true,
    property: purchase.property,
    loan: state.mortgageLoan,
    downPayment: paidDown,
    message: purchase.message + ' خرید با وام انجام شد؛ پیش‌پرداخت ' + paidDown.toLocaleString('fa-IR') + ' تومان و مبلغ وام ' + principal.toLocaleString('fa-IR') + ' تومان است. قسط ماهانه ' + monthlyPayment.toLocaleString('fa-IR') + ' تومان.'
  };
}

export function payMortgageInstallment(state) {
  Object.assign(state, createLifeState(state));
  const loan = state.mortgageLoan;
  if (!loan) return { ok: false, message: 'وام مسکن فعالی برای پرداخت وجود ندارد.' };
  if (state.cityDay < loan.nextDueDay) return { ok: false, message: 'هنوز موعد قسط نرسیده است؛ موعد پرداخت روز ' + loan.nextDueDay.toLocaleString('fa-IR') + ' است.' };
  const dueDay = loan.nextDueDay;
  const wasLate = state.cityDay > dueDay;
  const interest = Math.round(loan.remainingPrincipal * loan.monthlyInterestRate);
  const lateFee = loan.lateFee;
  const scheduledDue = loan.remainingPayments <= 1 ? loan.remainingPrincipal + interest + lateFee : loan.monthlyPayment + lateFee;
  const due = Math.min(scheduledDue, loan.remainingPrincipal + interest + lateFee);
  if (state.money + state.bankBalance < due) return { ok: false, message: 'موجودی نقدی و بانکی برای پرداخت کامل قسط کافی نیست؛ مبلغ قسط با جریمه ' + due.toLocaleString('fa-IR') + ' تومان است.' };
  const fromBank = Math.min(state.bankBalance, due);
  state.bankBalance -= fromBank;
  state.money -= due - fromBank;
  const principalPaid = Math.min(loan.remainingPrincipal, Math.max(0, due - interest - lateFee));
  loan.remainingPrincipal = Math.max(0, loan.remainingPrincipal - principalPaid);
  loan.totalInterestPaid += interest;
  loan.lateFee = 0;
  loan.remainingPayments = Math.max(0, loan.remainingPayments - 1);
  loan.nextDueDay += 30;
  if (wasLate && loan.lastPenaltyDueDay !== dueDay) state.creditScore = Math.max(300, state.creditScore - 10);
  else if (!wasLate) state.creditScore = Math.min(850, state.creditScore + 8);
  recordCreditPayment(state, wasLate, dueDay);
  if (loan.remainingPrincipal === 0 || loan.remainingPayments === 0) {
    loan.remainingPrincipal = 0;
    state.mortgageLoan = null;
    return { ok: true, paid: due, principalPaid, interestPaid: interest, lateFeePaid: lateFee, closed: true, message: 'آخرین قسط پرداخت شد؛ وام مسکن به‌طور کامل تسویه شد. امتیاز اعتباری: ' + state.creditScore.toLocaleString('fa-IR') + '.' };
  }
  loan.status = state.cityDay >= loan.nextDueDay ? 'overdue' : 'active';
  return { ok: true, paid: due, principalPaid, interestPaid: interest, lateFeePaid: lateFee, remainingPrincipal: loan.remainingPrincipal, creditScore: state.creditScore, message: 'قسط پرداخت شد؛ ماندهٔ اصل وام ' + loan.remainingPrincipal.toLocaleString('fa-IR') + ' تومان و امتیاز اعتباری ' + state.creditScore.toLocaleString('fa-IR') + ' است.' };
}


export function applyBankLoan(state, type = 'personal') {
  Object.assign(state, createLifeState(state));
  const loanType = type === 'business' ? 'business' : type === 'personal' ? 'personal' : null;
  if (!loanType) return { ok: false, message: 'نوع وام معتبر نیست.' };
  if (state.bankLoan) return { ok: false, message: 'تا تسویه وام بانکی فعلی، وام جدید پرداخت نمی‌شود.' };
  if (state.mortgageLoan) return { ok: false, message: 'با وجود وام مسکن فعال، درخواست وام بانکی جدید پذیرفته نمی‌شود.' };
  if (state.creditScore < 620) return { ok: false, message: 'برای دریافت وام، امتیاز اعتباری باید حداقل ۶۲۰ باشد.' };
  if (loanType === 'business' && state.businesses.length === 0) return { ok: false, message: 'وام کسب‌وکار فقط برای صاحب یک کسب‌وکار فعال قابل دریافت است.' };
  const principal = loanType === 'business' ? 20000000 : 5000000;
  const baseRate = loanType === 'business' ? 0.025 : 0.02;
  const monthlyInterestRate = Math.max(0.012, Math.round((baseRate - getBankCustomerTier(state).discountRate) * 10000) / 10000);
  const termMonths = loanType === 'business' ? 8 : 6;
  const monthlyPayment = mortgagePaymentFor(principal, monthlyInterestRate, termMonths);
  state.money += principal;
  state.bankLoan = {
    type: loanType, principal, remainingPrincipal: principal, monthlyPayment,
    monthlyInterestRate, remainingPayments: termMonths, nextDueDay: state.cityDay + 30,
    lateFee: 0, missedPayments: 0, lastPenaltyDueDay: 0, totalInterestPaid: 0, status: 'active'
  };
  return { ok: true, loan: state.bankLoan, message: (loanType === 'business' ? 'وام کسب‌وکار' : 'وام شخصی') + ' به مبلغ ' + principal.toLocaleString('fa-IR') + ' تومان به موجودی نقدی اضافه شد؛ قسط ماهانه ' + monthlyPayment.toLocaleString('fa-IR') + ' تومان است.' };
}


export function applySecuredBankLoan(state, security = {}) {
  Object.assign(state, createLifeState(state));
  if (state.bankLoan || state.mortgageLoan) return { ok: false, message: 'برای دریافت وام تضمین‌شده، ابتدا تمام وام‌های فعال را تسویه کن.' };
  if (state.creditScore < 580) return { ok: false, message: 'امتیاز اعتباری برای وام تضمین‌شده باید حداقل ۵۸۰ باشد.' };
  let collateral = null;
  let guarantor = null;
  let principal = 0;
  let securityRecord = null;
  if (security.kind === 'property') {
    collateral = state.properties.find(item => item.id === security.propertyId);
    if (!collateral) return { ok: false, message: 'ملک وثیقه در دارایی‌هایت پیدا نشد.' };
    if (state.mortgageLoan?.propertyId === collateral.id) return { ok: false, message: 'ملکی که هنوز در رهن وام مسکن است، وثیقهٔ دوم نمی‌شود.' };
    if (collateral.unitAssignment?.listing?.active) return { ok: false, message: 'ابتدا آگهی فروش این ملک را لغو کن؛ ملک آگهی‌شده وثیقه پذیرفته نمی‌شود.' };
    const collateralValue = Math.floor((Number(collateral.price) || 0) * Math.max(0, Math.min(100, Number(collateral.condition ?? 100))) / 100);
    principal = Math.min(25000000, Math.floor(collateralValue * 0.35));
    if (principal < 10000000) return { ok: false, message: 'ارزش وثیقه برای دریافت حداقل وام ۱۰ میلیون تومانی کافی نیست.' };
    securityRecord = { kind: 'property', propertyId: collateral.id, propertyTitle: collateral.title, collateralValue };
  } else if (security.kind === 'guarantor') {
    guarantor = CITY_NPCS.find(person => person.id === security.npcId);
    if (!guarantor || guarantor.id === LANDLORD_NPC.id || guarantor.role === 'تعمیرکار ساختمان') return { ok: false, message: 'این شهروند نمی‌تواند ضامن این وام باشد.' };
    const relationship = Math.max(0, Math.min(100, Number(state.relationships[guarantor.id]) || 0));
    if (relationship < 70) return { ok: false, message: 'برای ضمانت، رابطهٔ شهروند با تو باید حداقل ۷۰ از ۱۰۰ باشد.' };
    principal = 8000000;
    securityRecord = { kind: 'guarantor', npcId: guarantor.id, npcName: guarantor.name, relationshipAtApproval: relationship };
  } else {
    return { ok: false, message: 'نوع تضمین معتبر نیست؛ وثیقهٔ ملکی یا ضامن معتبر انتخاب کن.' };
  }
  const monthlyInterestRate = Math.max(0.012, Math.round((0.018 - getBankCustomerTier(state).discountRate) * 10000) / 10000);
  const termMonths = security.kind === 'property' ? 12 : 10;
  const monthlyPayment = mortgagePaymentFor(principal, monthlyInterestRate, termMonths);
  state.money += principal;
  state.bankLoan = {
    type: 'personal', principal, remainingPrincipal: principal, monthlyPayment,
    monthlyInterestRate, remainingPayments: termMonths, nextDueDay: state.cityDay + 30,
    lateFee: 0, missedPayments: 0, lastPenaltyDueDay: 0, totalInterestPaid: 0,
    security: securityRecord, status: 'active'
  };
  return {
    ok: true, loan: state.bankLoan,
    message: (collateral ? 'وام با وثیقهٔ '+collateral.title : 'وام با ضمانت '+guarantor.name)
      +' به مبلغ '+principal.toLocaleString('fa-IR')+' تومان تصویب شد؛ قسط ماهانه '+monthlyPayment.toLocaleString('fa-IR')+' تومان است.'
  };
}

export function payBankLoanInstallment(state) {
  Object.assign(state, createLifeState(state));
  const loan = state.bankLoan;
  if (!loan) return { ok: false, message: 'وام شخصی یا کسب‌وکار فعالی برای پرداخت وجود ندارد.' };
  if (loan.status === 'defaulted') return { ok: false, message: 'این وام وارد نکول شده است؛ از گزینهٔ تسویه کامل یا تعیین تکلیف وثیقه در بانک استفاده کن.' };
  if (state.cityDay < loan.nextDueDay) return { ok: false, message: 'هنوز موعد قسط نرسیده است؛ موعد روز ' + loan.nextDueDay.toLocaleString('fa-IR') + ' است.' };
  const dueDay = loan.nextDueDay;
  const wasLate = state.cityDay > dueDay;
  const interest = Math.round(loan.remainingPrincipal * loan.monthlyInterestRate);
  const lateFee = loan.lateFee;
  const due = Math.min(loan.remainingPayments <= 1 ? loan.remainingPrincipal + interest + lateFee : loan.monthlyPayment + lateFee, loan.remainingPrincipal + interest + lateFee);
  if (state.money + state.bankBalance < due) return { ok: false, message: 'موجودی نقدی و بانکی برای پرداخت قسط ' + due.toLocaleString('fa-IR') + ' تومان کافی نیست.' };
  const fromBank = Math.min(state.bankBalance, due);
  state.bankBalance -= fromBank;
  state.money -= due - fromBank;
  const principalPaid = Math.min(loan.remainingPrincipal, Math.max(0, due - interest - lateFee));
  loan.remainingPrincipal = Math.max(0, loan.remainingPrincipal - principalPaid);
  loan.totalInterestPaid += interest;
  loan.lateFee = 0;
  loan.remainingPayments = Math.max(0, loan.remainingPayments - 1);
  loan.nextDueDay += 30;
  if (wasLate && loan.lastPenaltyDueDay !== dueDay) state.creditScore = Math.max(300, state.creditScore - 10);
  else if (!wasLate) state.creditScore = Math.min(850, state.creditScore + 6);
  recordCreditPayment(state, wasLate, dueDay);
  if (loan.remainingPrincipal === 0 || loan.remainingPayments === 0) {
    state.bankLoan = null;
    return { ok: true, paid: due, closed: true, creditScore: state.creditScore, message: 'وام بانکی به‌طور کامل تسویه شد. امتیاز اعتباری: ' + state.creditScore.toLocaleString('fa-IR') + '.' };
  }
  loan.status = state.cityDay >= loan.nextDueDay ? 'overdue' : 'active';
  return { ok: true, paid: due, principalPaid, interestPaid: interest, lateFeePaid: lateFee, remainingPrincipal: loan.remainingPrincipal, creditScore: state.creditScore, message: 'قسط وام پرداخت شد؛ ماندهٔ بدهی ' + loan.remainingPrincipal.toLocaleString('fa-IR') + ' تومان است.' };
}

export function restructureDefaultedBankLoan(state) {
  Object.assign(state, createLifeState(state));
  const loan = state.bankLoan;
  if (!loan || loan.status !== 'defaulted') return { ok: false, message: 'فقط وام نکول‌شده قابل بازسازی است.' };
  if (state.cityDay > loan.gracePeriodUntilDay) return { ok: false, message: 'مهلت بازسازی بدهی پایان یافته است.' };
  if (loan.restructureCount >= 1) return { ok: false, message: 'برای هر وام فقط یک بار امکان بازسازی بدهی وجود دارد.' };
  const accruedInterest = Math.round(loan.remainingPrincipal * loan.monthlyInterestRate);
  const totalDue = loan.remainingPrincipal + accruedInterest + loan.lateFee;
  const downPayment = Math.ceil(totalDue * 0.15);
  if (state.money + state.bankBalance < downPayment) return { ok: false, downPayment, message: 'برای بازسازی وام، پیش‌پرداخت ۱۵ درصدی به مبلغ ' + downPayment.toLocaleString('fa-IR') + ' تومان لازم است.' };
  const fromBank = Math.min(state.bankBalance, downPayment);
  state.bankBalance -= fromBank;
  state.money -= downPayment - fromBank;
  const refinancedPrincipal = totalDue - downPayment;
  const rate = 0.02;
  const term = 6;
  const monthlyPayment = Math.ceil(refinancedPrincipal * rate / (1 - Math.pow(1 + rate, -term)));
  loan.principal = refinancedPrincipal;
  loan.remainingPrincipal = refinancedPrincipal;
  loan.monthlyInterestRate = rate;
  loan.monthlyPayment = monthlyPayment;
  loan.remainingPayments = term;
  loan.nextDueDay = state.cityDay + 30;
  loan.lateFee = 0;
  loan.missedPayments = 0;
  loan.lastPenaltyDueDay = 0;
  loan.status = 'active';
  loan.defaultedDay = 0;
  loan.gracePeriodUntilDay = 0;
  loan.restructureCount += 1;
  state.creditScore = Math.min(650, state.creditScore + 10);
  state.bankNotices.push({ id: 'loan-restructured-' + state.cityDay, day: state.cityDay, type: 'restructured', message: 'بازسازی وام انجام شد؛ پیش‌پرداخت ۱۵ درصدی دریافت و مانده بدهی در ۶ قسط جدید زمان‌بندی شد.' });
  return { ok: true, downPayment, remainingPrincipal: refinancedPrincipal, monthlyPayment, remainingPayments: term, creditScore: state.creditScore, message: 'وام بازسازی شد؛ پیش‌پرداخت ' + downPayment.toLocaleString('fa-IR') + ' تومان پرداخت شد و مانده در ۶ قسط ماهانهٔ جدید تنظیم شد. وثیقه و ضامن قبلی تا تسویه نهایی پابرجا می‌مانند.' };
}

export function settleDefaultedBankLoan(state) {
  Object.assign(state, createLifeState(state));
  const loan = state.bankLoan;
  if (!loan || loan.status !== 'defaulted') return { ok: false, message: 'وام نکول‌شده‌ای برای تسویه وجود ندارد.' };
  const interest = Math.round(loan.remainingPrincipal * loan.monthlyInterestRate);
  const due = loan.remainingPrincipal + interest + loan.lateFee;
  if (state.money + state.bankBalance < due) return { ok: false, due, message: 'برای تسویه کامل وام نکول‌شده به ' + due.toLocaleString('fa-IR') + ' تومان نیاز است.' };
  const fromBank = Math.min(state.bankBalance, due);
  state.bankBalance -= fromBank;
  state.money -= due - fromBank;
  state.bankNotices.push({ id: 'loan-settled-' + state.cityDay, day: state.cityDay, type: 'settled', message: 'وام نکول‌شده به‌طور کامل تسویه شد و تمام محدودیت‌های وثیقه برداشته شد.' });
  state.bankLoan = null;
  return { ok: true, paid: due, message: 'کل بدهی وام نکول‌شده پرداخت شد؛ وثیقه آزاد و پرونده وام بسته شد.' };
}

export function forecloseBankLoanCollateral(state) {
  Object.assign(state, createLifeState(state));
  const loan = state.bankLoan;
  if (!loan || loan.status !== 'defaulted' || loan.security?.kind !== 'property') return { ok: false, message: 'برای این وام وثیقهٔ ملکیِ آمادهٔ واگذاری وجود ندارد.' };
  if (state.cityDay < loan.gracePeriodUntilDay) return { ok: false, message: 'مهلت اخطار تا روز ' + loan.gracePeriodUntilDay.toLocaleString('fa-IR') + ' ادامه دارد؛ واگذاری وثیقه هنوز مجاز نیست.' };
  const index = state.properties.findIndex(item => item.id === loan.security.propertyId);
  if (index < 0) return { ok: false, message: 'ملک وثیقه در دارایی‌ها پیدا نشد؛ پرونده برای بررسی دستی باز می‌ماند.' };
  const property = state.properties[index];
  const interest = Math.round(loan.remainingPrincipal * loan.monthlyInterestRate);
  const debt = loan.remainingPrincipal + interest + loan.lateFee;
  const recovery = Math.max(0, Math.floor(loan.security.collateralValue));
  const surplus = Math.max(0, recovery - debt);
  state.properties.splice(index, 1);
  state.investedCapital = Math.max(0, state.investedCapital - Math.max(0, Number(property.price) || 0));
  state.money += surplus;
  state.bankNotices.push({ id: 'collateral-foreclosed-' + state.cityDay, day: state.cityDay, type: 'foreclosure', message: 'وثیقهٔ ملکی پس از پایان مهلت اخطار به بانک واگذار شد؛ ارزش بازیافتی ' + recovery.toLocaleString('fa-IR') + ' تومان در برابر بدهی ' + debt.toLocaleString('fa-IR') + ' تومان محاسبه شد.' });
  state.bankLoan = null;
  return { ok: true, property, recovery, debt, surplus, message: property.title + ' پس از پایان مهلت قانونی بازی به بانک واگذار شد؛ بدهی بسته شد و مازاد احتمالی به موجودی برگشت.' };
}

export function interactWithNpc(state, npcId, now = Date.now()) {
  Object.assign(state, createLifeState(state));
  const npc = CITY_NPCS.find(person => person.id === npcId);
  if (!npc) return { ok: false, message: 'این شهروند پیدا نشد.' };
  state.relationships[npcId] = Math.min(100, (Number(state.relationships[npcId]) || 0) + 5);
  const memory = Array.isArray(state.npcMemory[npcId]) ? state.npcMemory[npcId] : [];
  memory.push({ at: now, note: 'بازیکن با ' + npc.name + ' گفت‌وگو کرد.' });
  state.npcMemory[npcId] = memory.slice(-5);
  return { ok: true, npc, relationship: state.relationships[npcId], message: 'با ' + npc.name + ' گفت‌وگو کردی؛ رابطه بهتر شد.' };
}

export function createSocialPost(state, text, now = Date.now()) {
  Object.assign(state, createLifeState(state));
  const content = String(text || '').trim().slice(0, 180);
  if (!content) return { ok: false, message: 'متن پست خالی است.' };
  state.socialPosts.push({ author: 'شما', text: content, at: now });
  state.socialPosts = state.socialPosts.slice(-30);
  return { ok: true, message: 'پستت در شبکه اجتماعی منتشر شد.' };
}

export function getSocialFeed(state) {
  const sample = [
    { author: 'هستی', text: 'امروز برای درس خواندن به کتابخانه رفتم.' },
    { author: 'آرمان', text: 'ترافیک عصر کیانپارس کمی سنگین شده.' },
    { author: 'یاس', text: 'کافه امروز تا ساعت ۲۲ باز است.' }
  ];
  const own = (state.socialPosts || []).map(post => ({ ...post }));
  return [...sample.map(post => ({ ...post, at: 0 })), ...own].sort((a, b) => b.at - a.at).slice(0, 8);
}

export function purchaseProperty(state, propertyId) {
  Object.assign(state, createLifeState(state));
  const property = PROPERTY_CATALOG[propertyId];
  if (!property) return { ok: false, message: 'این ملک در فهرست املاک نیست.' };
  if (state.properties.some(item => item.id === propertyId)) return { ok: false, message: 'این ملک را قبلاً خریده‌ای.' };
  if (state.money < property.price) return { ok: false, message: 'موجودی نقدی برای خرید این ملک کافی نیست.' };
  const tenantPool = CITY_NPCS.filter(person => person.id !== LANDLORD_NPC.id && person.id !== 'building-repair-hamid' && !state.properties.some(item => item.tenantId === person.id));
  const tenant = tenantPool[0] || null;
  state.money -= property.price;
  const ownedProperty = {
    id: propertyId, ...property, purchasedDay: state.cityDay,
    tenantId: tenant?.id || null, tenantName: tenant?.name || 'در انتظار مستأجر',
    occupied: Boolean(tenant),
    condition: 100, wearDays: 0, tenantSatisfaction: 100, mapLocation: null,
    lease: { status: tenant ? 'active' : 'vacant', daysRemaining: tenant ? 30 : 0, dailyRent: property.dailyRent, startedDay: state.cityDay, renewals: 0 }
  };
  state.properties.push(ownedProperty);
  state.investedCapital += property.price;
  return {
    ok: true, property: ownedProperty,
    message: property.title + ' در محلهٔ ' + property.district + ' خریداری شد. ' +
      (tenant ? 'مستأجر: ' + tenant.name + '؛' : 'ملک فعلاً خالی است؛') +
      ' درآمد اجارهٔ روزانه ' + property.dailyRent.toLocaleString('fa-IR') + ' تومان.'
  };
}

export function assignPropertyUnit(state, propertyId, building = {}) {
  Object.assign(state, createLifeState(state));
  const property = state.properties.find(item => item.id === propertyId);
  if (!property) return { ok: false, message: 'ملک در سبد دارایی‌ها پیدا نشد.' };
  const mapLocation = property.mapLocation;
  const osmId = String(building.id ?? mapLocation?.osmId ?? '');
  if (!mapLocation || !osmId) return { ok: false, message: 'برای این ملک ساختمان نقشه‌ای ثبت نشده است.' };
  const tags = building.tags && typeof building.tags === 'object' ? building.tags : mapLocation.tags || {};
  const levelsValue = Number(tags['building:levels'] ?? tags.levels);
  const levels = Number.isFinite(levelsValue) && levelsValue > 0 ? Math.min(100, Math.floor(levelsValue)) : 1;
  const flatsValue = Number(tags['building:flats'] ?? tags['addr:flats'] ?? tags['building:units']);
  const hasVerifiedUnitCount = Number.isFinite(flatsValue) && flatsValue > 0;
  const totalUnits = hasVerifiedUnitCount ? Math.min(1000, Math.floor(flatsValue)) : levels;
  const unitsPerFloor = Math.max(1, Math.ceil(totalUnits / levels));
  const occupiedSlots = state.properties
    .filter(item => item.id !== propertyId && String(item.mapLocation?.osmId || '') === osmId && item.unitAssignment)
    .map(item => item.unitAssignment.unitNumber);
  let unitNumber = 1;
  while (occupiedSlots.includes(unitNumber) && unitNumber <= totalUnits) unitNumber += 1;
  if (unitNumber > totalUnits) return { ok: false, message: 'برای این ساختمان واحد آزاد دیگری در داده‌های ثبت‌شده وجود ندارد.' };
  const floor = Math.min(levels, Math.floor((unitNumber - 1) / unitsPerFloor) + 1);
  const parkingValue = Number(tags['parking:spaces'] ?? tags['building:parking:spaces']);
  const hasParkingData = Number.isFinite(parkingValue) && parkingValue >= 0;
  const parkingSpaces = hasParkingData ? Math.floor(parkingValue) : null;
  const usedParking = state.properties.filter(item => item.id !== propertyId && String(item.mapLocation?.osmId || '') === osmId && item.unitAssignment?.parking === 'assigned').length;
  const parking = hasParkingData ? (usedParking < parkingSpaces ? 'assigned' : 'not_listed') : 'unknown';
  property.unitAssignment = {
    buildingId: osmId,
    floor,
    unitNumber,
    totalUnits,
    totalFloors: levels,
    estimated: !hasVerifiedUnitCount || !Number.isFinite(levelsValue) || levelsValue <= 0,
    parking,
    parkingSpaces
  };
  return {
    ok: true,
    unit: property.unitAssignment,
    message: 'واحد ' + unitNumber.toLocaleString('fa-IR') + '، طبقه ' + floor.toLocaleString('fa-IR') + ' برای این ملک ثبت شد.' +
      (parking === 'assigned' ? ' ظرفیت پارکینگ در دادهٔ نقشه موجود بود و یک جایگاه تخصیص یافت.' : parking === 'not_listed' ? ' ظرفیت پارکینگ ثبت‌شدهٔ ساختمان تکمیل است.' : ' وضعیت پارکینگ در داده‌های نقشه مشخص نیست.')
  };
}


export function listPropertyUnitForSale(state, propertyId, askingPrice = null) {
  Object.assign(state, createLifeState(state));
  const property = state.properties.find(item => item.id === propertyId);
  if (!property) return { ok: false, message: 'این واحد در سبد دارایی‌ها پیدا نشد.' };
  if (state.bankLoan?.security?.kind === 'property' && state.bankLoan.security.propertyId === propertyId) return { ok: false, message: 'این ملک تا تسویهٔ وام بانکی در وثیقه است و آگهی فروش نمی‌شود.' };
  if (!property.unitAssignment) return { ok: false, message: 'برای ثبت آگهی، ابتدا باید واحد این ملک به یک ساختمان نقشه‌ای متصل شود.' };
  if (property.unitAssignment.listing?.active) return { ok: false, message: 'این واحد هم‌اکنون آگهی فعال دارد.' };
  const price = askingPrice == null ? Math.max(1, Math.floor(Number(property.price) || 0)) : Math.floor(Number(askingPrice));
  if (!Number.isFinite(price) || price <= 0) return { ok: false, message: 'قیمت آگهی باید عددی بیشتر از صفر باشد.' };
  if (price > 1000000000000) return { ok: false, message: 'قیمت واردشده از سقف مجاز سامانه بیشتر است.' };
  property.unitAssignment.listing = { active: true, askingPrice: price, listedDay: state.cityDay };
  return { ok: true, property, listing: property.unitAssignment.listing, message: 'آگهی فروش واحد ' + property.unitAssignment.unitNumber.toLocaleString('fa-IR') + ' با قیمت ' + price.toLocaleString('fa-IR') + ' تومان در بازار املاک ثبت شد. قرارداد مستأجر و درآمد اجاره تا زمان فروش حفظ می‌شود.' };
}

export function createPropertyUnitOffer(state, propertyId) {
  Object.assign(state, createLifeState(state));
  const property = state.properties.find(item => item.id === propertyId);
  const listing = property?.unitAssignment?.listing;
  if (!property || !listing?.active) return { ok: false, message: 'برای این واحد آگهی فعال وجود ندارد.' };
  if (listing.offer?.status === 'pending') return { ok: false, message: 'یک پیشنهاد خرید در انتظار پاسخ توست.' };
  const buyers = CITY_NPCS.filter(person => person.id !== LANDLORD_NPC.id && person.id !== property.tenantId && person.role !== 'تعمیرکار ساختمان');
  if (!buyers.length) return { ok: false, message: 'در حال حاضر خریدار واجد شرایطی پیدا نشد.' };
  const seed = Math.abs(String(property.id).split('').reduce((sum, char) => sum + char.charCodeAt(0), state.cityDay));
  const buyer = buyers[seed % buyers.length];
  const factor = 0.9 + (state.cityDay % 7) * 0.015;
  const amount = Math.max(1, Math.floor(listing.askingPrice * factor));
  listing.offer = { id: 'offer-' + property.id + '-' + state.cityDay, buyerId: buyer.id, buyerName: buyer.name, amount, status: 'pending', createdDay: state.cityDay };
  return { ok: true, offer: listing.offer, property, message: buyer.name + ' برای واحد ' + property.unitAssignment.unitNumber.toLocaleString('fa-IR') + ' پیشنهاد ' + amount.toLocaleString('fa-IR') + ' تومان داده است. پس از کسر هزینه معامله و اثر کیفیت ملک، مبلغ نهایی محاسبه می‌شود.' };
}

export function counterPropertyUnitOffer(state, propertyId, percent = 5) {
  Object.assign(state, createLifeState(state));
  const property = state.properties.find(item => item.id === propertyId);
  const listing = property?.unitAssignment?.listing;
  const offer = listing?.offer;
  if (!property || !listing?.active || offer?.status !== 'pending') return { ok: false, message: 'پیشنهاد فعالی برای مذاکره وجود ندارد.' };
  const increase = Number(percent);
  if (!Number.isFinite(increase) || increase <= 0 || increase > 20) return { ok: false, message: 'درصد پیشنهاد متقابل باید بین ۱ تا ۲۰ باشد.' };
  const counterAmount = Math.floor(offer.amount * (1 + increase / 100));
  const buyerLimit = Math.floor(listing.askingPrice * (1.01 + (state.cityDay % 3) * 0.01));
  if (counterAmount <= buyerLimit) {
    listing.offer = { ...offer, amount: counterAmount, counteredAmount: counterAmount, counterAccepted: true, counteredDay: state.cityDay };
    return { ok: true, accepted: true, offer: listing.offer, message: offer.buyerName + ' پیشنهاد متقابل ' + counterAmount.toLocaleString('fa-IR') + ' تومان را پذیرفت. برای نهایی‌کردن معامله، پیشنهاد جدید را تأیید کن.' };
  }
  listing.offer = { ...offer, counteredAmount: counterAmount, counterAccepted: false, counteredDay: state.cityDay };
  return { ok: true, accepted: false, offer: listing.offer, message: offer.buyerName + ' با مبلغ متقابل ' + counterAmount.toLocaleString('fa-IR') + ' تومان موافقت نکرد؛ پیشنهاد اولیه ' + offer.amount.toLocaleString('fa-IR') + ' تومان همچنان معتبر است.' };
}

export function resolvePropertyUnitOffer(state, propertyId, decision) {
  Object.assign(state, createLifeState(state));
  const property = state.properties.find(item => item.id === propertyId);
  const offer = property?.unitAssignment?.listing?.offer;
  if (!property || !property.unitAssignment?.listing?.active || offer?.status !== 'pending') return { ok: false, message: 'پیشنهاد خرید فعالی برای این واحد وجود ندارد.' };
  if (decision === 'reject') {
    property.unitAssignment.listing.offer = { ...offer, status: 'rejected', resolvedDay: state.cityDay };
    return { ok: true, accepted: false, offer, message: 'پیشنهاد ' + offer.buyerName + ' رد شد؛ آگهی فروش همچنان فعال است.' };
  }
  if (decision !== 'accept') return { ok: false, message: 'تصمیم معامله معتبر نیست.' };
  const acceptedAmount = offer.amount;
  property.unitAssignment.listing.offer = { ...offer, status: 'accepted', resolvedDay: state.cityDay };
  const result = sellProperty(state, propertyId);
  if (!result.ok) return result;
  result.offer = offer;
  return { ...result, message: 'معامله با ' + offer.buyerName + ' نهایی شد؛ واحد ' + result.property.unitAssignment.unitNumber.toLocaleString('fa-IR') + ' با مبلغ پیشنهادی ' + acceptedAmount.toLocaleString('fa-IR') + ' تومان فروخته شد و ' + result.salePrice.toLocaleString('fa-IR') + ' تومان پس از هزینه معامله و محاسبه کیفیت به موجودی اضافه شد.' };
}

export function cancelPropertyUnitListing(state, propertyId) {
  Object.assign(state, createLifeState(state));
  const property = state.properties.find(item => item.id === propertyId);
  if (!property?.unitAssignment?.listing?.active) return { ok: false, message: 'برای این واحد آگهی فعالی وجود ندارد.' };
  property.unitAssignment.listing = null;
  return { ok: true, property, message: 'آگهی فروش واحد ' + property.unitAssignment.unitNumber.toLocaleString('fa-IR') + ' لغو شد؛ مالکیت و قرارداد اجاره بدون تغییر باقی ماند.' };
}

export function renewPropertyLease(state, propertyId) {
  Object.assign(state, createLifeState(state));
  const property = state.properties.find(item => item.id === propertyId);
  if (!property || !property.lease || property.lease.status !== 'active') return { ok: false, message: 'برای این ملک قرارداد فعالی وجود ندارد.' };
  if (property.lease.daysRemaining > 7) return { ok: false, message: 'تمدید قرارداد فقط در ۷ روز پایانی ممکن است.' };
  if (property.tenantSatisfaction < 40) return { ok: false, message: 'رضایت مستأجر پایین است؛ ابتدا کیفیت ملک را بهتر کن و شرایط سکونت را بهبود بده.' };
  property.lease.daysRemaining += 30;
  property.lease.renewals += 1;
  return { ok: true, daysRemaining: property.lease.daysRemaining, message: 'قرارداد مستأجر برای ۳۰ روز دیگر تمدید شد.' };
}

export function reletProperty(state, propertyId) {
  Object.assign(state, createLifeState(state));
  const property = state.properties.find(item => item.id === propertyId);
  if (!property) return { ok: false, message: 'ملک در سبد دارایی‌ها پیدا نشد.' };
  if (property.lease?.status === 'active' && property.lease.daysRemaining > 0) return { ok: false, message: 'این واحد هنوز مستأجر دارد.' };
  const tenantPool = CITY_NPCS.filter(person => person.id !== LANDLORD_NPC.id && !state.properties.some(item => item.tenantId === person.id));
  const tenant = tenantPool[0];
  if (!tenant) return { ok: false, message: 'در حال حاضر مستأجر جدیدی در دسترس نیست.' };
  property.tenantId = tenant.id;
  property.tenantName = tenant.name;
  property.occupied = true;
  property.lease = { status: 'active', daysRemaining: 30, dailyRent: Math.max(0, Number(property.dailyRent) || 0), startedDay: state.cityDay, renewals: 0 };
  return { ok: true, tenant, message: 'قرارداد ۳۰ روزه با ' + tenant.name + ' برای ' + property.title + ' ثبت شد.' };
}

export function repairProperty(state, propertyId) {
  Object.assign(state, createLifeState(state));
  const property = state.properties.find(item => item.id === propertyId);
  if (!property) return { ok: false, message: 'ملک در سبد دارایی‌ها پیدا نشد.' };
  const condition = Math.max(0, Math.min(100, Number(property.condition) || 0));
  const missing = 100 - condition;
  if (missing <= 0) return { ok: false, message: 'این ملک در وضعیت سالم قرار دارد و به تعمیر نیاز ندارد.' };
  const repairCost = missing * 25000;
  if (state.money < repairCost) return { ok: false, message: 'برای تعمیر کامل ملک ' + repairCost.toLocaleString('fa-IR') + ' تومان لازم است.' };
  state.money -= repairCost;
  const conditionBefore = condition;
  property.condition = 100;
  property.wearDays = 0;
  state.repairHistory.push({
    propertyId: property.id, propertyTitle: property.title, day: state.cityDay,
    method: 'self', technicianId: null, technicianName: null,
    conditionBefore, conditionAfter: 100, cost: repairCost
  });
  state.repairHistory = state.repairHistory.slice(-30);
  return { ok: true, repairCost, property, message: property.title + ' تعمیر شد؛ کیفیت ساختمان به ۱۰۰٪ برگشت و ' + repairCost.toLocaleString('fa-IR') + ' تومان هزینه شد.' };
}

export function orderPropertyRepair(state, propertyId) {
  Object.assign(state, createLifeState(state));
  const property = state.properties.find(item => item.id === propertyId);
  if (!property) return { ok: false, message: 'ملک در سبد دارایی‌ها پیدا نشد.' };
  if (state.repairJobs.length) return { ok: false, message: 'حمید رضایی در حال انجام مأموریت تعمیر دیگری است؛ پس از پایان آن دوباره سفارش بده.' };
  const condition = Math.max(0, Math.min(100, Number(property.condition ?? 100)));
  const missing = 100 - condition;
  if (missing <= 0) return { ok: false, message: 'این ملک سالم است و نیازی به سفارش تعمیرکار ندارد.' };
  const serviceFee = 100000;
  const repairCost = serviceFee + missing * 30000;
  if (state.money < repairCost) return { ok: false, repairCost, message: 'برای اعزام حمید رضایی و تعمیر کامل ملک ' + repairCost.toLocaleString('fa-IR') + ' تومان لازم است.' };
  state.money -= repairCost;
  const technician = CITY_NPCS.find(person => person.id === 'building-repair-hamid');
  const now = (state.cityDay - 1) * 1440 + state.hour * 60 + state.minute;
  const job = {
    id: 'repair-' + property.id + '-' + now,
    propertyId: property.id,
    propertyTitle: property.title,
    technicianId: technician?.id || 'building-repair-hamid',
    technicianName: technician?.name || 'حمید رضایی',
    status: 'travelling',
    startedAt: now,
    arrivalAt: now + 45,
    finishAt: now + 120,
    conditionBefore: condition,
    propertyLocation: property.mapLocation ? { ...property.mapLocation } : null,
    cost: repairCost
  };
  state.repairJobs.push(job);
  return { ok: true, repairCost, serviceFee, property, technician, job, message: 'مأموریت برای حمید رضایی ثبت شد. او به سمت محل کار حرکت می‌کند؛ حدود ۴۵ دقیقه تا شروع تعمیر و ۱۲۰ دقیقه تا تحویل نهایی زمان لازم است.' };
}

export function sellProperty(state, propertyId) {
  Object.assign(state, createLifeState(state));
  const index = state.properties.findIndex(item => item.id === propertyId);
  if (index < 0) return { ok: false, message: 'این ملک در سبد دارایی‌هایت نیست.' };
  const property = state.properties[index];
  if (state.bankLoan?.security?.kind === 'property' && state.bankLoan.security.propertyId === propertyId) return { ok: false, message: 'این ملک تا تسویهٔ وام بانکی در وثیقه است و قابل فروش نیست.' };
  const catalog = PROPERTY_CATALOG[property.id];
  const originalPrice = Math.max(0, Number(property.price) || Number(catalog?.price) || 0);
  if (!originalPrice) return { ok: false, message: 'ارزش فروش این ملک قابل محاسبه نیست.' };
  const conditionFactor = 0.5 + Math.max(0, Math.min(100, Number(property.condition ?? 100))) / 200;
  const activeListing = property.unitAssignment?.listing?.active ? property.unitAssignment.listing : null;
  const askingPrice = activeListing?.offer?.status === 'pending' ? activeListing.offer.amount : activeListing ? activeListing.askingPrice : originalPrice;
  const salePrice = Math.floor(askingPrice * 0.9 * conditionFactor);
  state.properties.splice(index, 1);
  state.money += salePrice;
  state.investedCapital = Math.max(0, state.investedCapital - originalPrice);
  return {
    ok: true,
    salePrice,
    property,
    message: property.title + ' فروخته شد؛ پس از کسر ۱۰٪ هزینه معامله، ' + salePrice.toLocaleString('fa-IR') + ' تومان به موجودی اضافه شد.'
  };
}

export function investInBusiness(state, businessId) {
  Object.assign(state, createLifeState(state));
  const business = BUSINESS_CATALOG[businessId];
  if (!business) return { ok: false, message: 'این کسب‌وکار در فهرست سرمایه‌گذاری نیست.' };
  if (state.businesses.some(item => item.id === businessId)) return { ok: false, message: 'از قبل در این کسب‌وکار سرمایه‌گذاری کرده‌ای.' };
  if (state.money < business.investment) return { ok: false, message: 'سرمایه نقدی کافی نیست.' };
  state.money -= business.investment;
  state.businesses.push({ id: businessId, ...business, purchasedDay: state.cityDay });
  state.investedCapital += business.investment;
  return { ok: true, business, message: 'سرمایه‌گذاری در ' + business.title + ' انجام شد؛ درآمد روزانه فعال شد.' };
}

export function getInvestmentSummary(state) {
  Object.assign(state, createLifeState(state));
  const propertyIncome = state.properties.reduce((sum, item) => sum + (item.lease?.status === 'active' && item.lease.daysRemaining > 0 && item.occupied !== false ? Math.floor((Number(item.lease.dailyRent) || Number(item.dailyRent) || 0) * propertyRentRate(item)) : 0), 0);
  const businessIncome = state.businesses.reduce((sum, item) => sum + (Number(item.dailyProfit) || 0), 0);
  return {
    properties: state.properties.slice(),
    businesses: state.businesses.slice(),
    dailyIncome: propertyIncome + businessIncome,
    investedCapital: state.investedCapital,
    totalEarned: state.economyIncome
  };
}

export function getCityEventText(state) {
  if (!state.activeEvent) return 'در حال حاضر رویداد ویژه‌ای در شهر فعال نیست. شهر به زندگی عادی خود ادامه می‌دهد.';
  return state.activeEvent.title + '\n' + state.activeEvent.description + '\nزمان باقی‌مانده: ' + Math.max(0, state.activeEvent.remainingMinutes || 0) + ' دقیقه';
}
