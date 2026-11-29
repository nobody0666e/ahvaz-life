// In-game municipal law, fines and court review system.
export const OFFENSES = Object.freeze({
  traffic: { title: 'تخلف رانندگی', fine: 300000, severity: 1 },
  disturbance: { title: 'ایجاد مزاحمت عمومی', fine: 150000, severity: 1 },
  propertyDamage: { title: 'آسیب به اموال شهری', fine: 750000, severity: 2 },
  fareEvasion: { title: 'فرار از پرداخت کرایه', fine: 100000, severity: 1 }
});

export function createLawState(input = {}) {
  return {
    wantedLevel: Math.max(0, Math.min(5, Number(input.wantedLevel) || 0)),
    cases: Array.isArray(input.cases) ? input.cases.slice(-20) : [],
    record: Array.isArray(input.record) ? input.record.slice(-30) : [],
    nextCaseId: Math.max(1, Number(input.nextCaseId) || 1)
  };
}

export function reportOffense(state, offenseId, cityDay = 1, location = 'اهواز') {
  state.law = createLawState(state.law);
  const offense = OFFENSES[offenseId];
  if (!offense) return { ok: false, message: 'نوع تخلف شناخته نشد.' };
  const existing = state.law.cases.find(item => item.offenseId === offenseId && item.status === 'open');
  if (existing) return { ok: false, message: 'برای این تخلف پروندهٔ باز داری.' };
  const record = {
    id: 'case-' + state.law.nextCaseId++,
    offenseId,
    title: offense.title,
    fine: offense.fine,
    severity: offense.severity,
    cityDay,
    location,
    status: 'open',
    courtRequested: false
  };
  state.law.cases.push(record);
  state.law.record.push({ ...record });
  state.law.wantedLevel = Math.min(5, state.law.wantedLevel + offense.severity);
  state.cityFine = state.law.cases.filter(item => item.status === 'open').reduce((sum,item)=>sum+item.fine,0);
  return { ok: true, case: record, message: 'پروندهٔ ' + offense.title + ' ثبت شد.' };
}

export function payFine(state, caseId) {
  state.law = createLawState(state.law);
  const record = state.law.cases.find(item => item.id === caseId && item.status === 'open');
  if (!record) return { ok: false, message: 'پروندهٔ باز برای پرداخت پیدا نشد.' };
  if ((Number(state.money)||0) < record.fine) return { ok: false, message: 'موجودی نقدی برای پرداخت جریمه کافی نیست.' };
  state.money -= record.fine;
  record.status = 'paid';
  state.law.wantedLevel = Math.max(0, state.law.wantedLevel - record.severity);
  state.cityFine = state.law.cases.filter(item => item.status === 'open').reduce((sum,item)=>sum+item.fine,0);
  return { ok: true, message: 'جریمه پرداخت شد و پرونده بسته شد.' };
}

export function requestCourtReview(state, caseId) {
  state.law = createLawState(state.law);
  const record = state.law.cases.find(item => item.id === caseId && item.status === 'open');
  if (!record) return { ok: false, message: 'پروندهٔ بازی برای بررسی پیدا نشد.' };
  if (record.courtRequested) return { ok: false, message: 'درخواست بررسی این پرونده قبلاً ثبت شده است.' };
  record.courtRequested = true;
  record.courtDay = Math.max(1, Number(state.cityDay)||1) + 1;
  return { ok: true, message: 'درخواست بررسی قضایی ثبت شد؛ جلسه برای روز بعد تعیین شد.' };
}

export function resolveCourtCase(state, caseId, verdict = 'upheld') {
  state.law = createLawState(state.law);
  const record = state.law.cases.find(item => item.id === caseId && item.status === 'open' && item.courtRequested);
  if (!record) return { ok: false, message: 'پروندهٔ در انتظار دادگاه پیدا نشد.' };
  if ((Number(state.cityDay)||1) < (Number(record.courtDay)||1)) return { ok: false, message: 'زمان جلسهٔ دادگاه هنوز نرسیده است.' };
  if (verdict === 'dismissed') {
    record.status = 'dismissed';
    state.law.wantedLevel = Math.max(0, state.law.wantedLevel - record.severity);
    state.cityFine = state.law.cases.filter(item => item.status === 'open').reduce((sum,item)=>sum+item.fine,0);
    return { ok: true, message: 'دادگاه پرونده را مختومه کرد؛ جریمه حذف شد.' };
  }
  record.status = 'upheld';
  return { ok: true, message: 'دادگاه جریمه را تأیید کرد؛ برای بستن پرونده آن را پرداخت کن.' };
}

export function getLawSummary(state) {
  state.law = createLawState(state.law);
  return {
    wantedLevel: state.law.wantedLevel,
    openCases: state.law.cases.filter(item => item.status === 'open'),
    closedCases: state.law.cases.filter(item => item.status !== 'open'),
    totalFine: state.law.cases.filter(item => item.status === 'open').reduce((sum,item)=>sum+item.fine,0)
  };
}
