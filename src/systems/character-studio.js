export const DEFAULT_CHARACTER_PROFILE = Object.freeze({
  name: 'شخصیت من',
  bodyType: 'masculine',
  height: 1.75,
  build: 1,
  accessories: 'auto',
  seed: 9072026,
  prompt: ''
});

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function hashText(value) {
  let hash = 2166136261;
  for (const char of String(value)) {
    hash ^= char.codePointAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) || 1;
}

export function normalizeCharacterProfile(input = {}) {
  const source = input && typeof input === 'object' ? input : {};
  const bodyType = source.bodyType === 'feminine' ? 'feminine' : 'masculine';
  const seed = Number.isFinite(Number(source.seed)) ? (Math.abs(Math.floor(Number(source.seed))) >>> 0) || 1 : DEFAULT_CHARACTER_PROFILE.seed;
  return {
    name: String(source.name || DEFAULT_CHARACTER_PROFILE.name).trim().slice(0, 32) || DEFAULT_CHARACTER_PROFILE.name,
    bodyType,
    height: Math.round(clamp(Number(source.height) || DEFAULT_CHARACTER_PROFILE.height, 1.5, 2) * 100) / 100,
    build: Math.round(clamp(Number(source.build) || DEFAULT_CHARACTER_PROFILE.build, 0.75, 1.25) * 100) / 100,
    accessories: source.accessories === 'none' ? 'none' : 'auto',
    seed,
    prompt: String(source.prompt || '').trim().slice(0, 500)
  };
}

export function deriveCharacterFromPrompt(prompt, base = DEFAULT_CHARACTER_PROFILE) {
  const text = String(prompt || '').trim().slice(0, 500);
  const normalized = text.toLocaleLowerCase('fa');
  const asciiDigits = normalized.replace(/[۰-۹٠-٩]/g, digit => String('۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩'.indexOf(digit) % 10));
  const profile = normalizeCharacterProfile({ ...base, prompt: text, seed: hashText(text || 'ahvaz-life-character') });

  if (/(زن|دختر|مونث|female|woman)/i.test(normalized)) profile.bodyType = 'feminine';
  if (/(مرد|پسر|مذکر|male|man)/i.test(normalized)) profile.bodyType = 'masculine';
  if (/(عینک|کلاه|اکسسوری|glasses|hat)/i.test(normalized)) profile.accessories = 'auto';
  if (/(بدون اکسسوری|بدون عینک|ساده|no accessories)/i.test(normalized)) profile.accessories = 'none';
  if (/(درشت|تنومند|قوی هیکل|stocky|broad)/i.test(normalized)) profile.build = 1.18;
  if (/(ظریف|لاغر|باریک|slim|slender)/i.test(normalized)) profile.build = 0.88;

  const cm = asciiDigits.match(/(?:قد\s*)?(1[5-9]\d|200)\s*(?:سانت|cm)/i);
  const metres = asciiDigits.match(/(?:قد\s*)?(1\.[5-9]\d?)\s*(?:متر|m)(?![a-z])/i);
  if (cm) profile.height = clamp(Number(cm[1]) / 100, 1.5, 2);
  else if (metres) profile.height = clamp(Number(metres[1]), 1.5, 2);

  return normalizeCharacterProfile(profile);
}

export function validateCharacterReferenceImage(file, maxBytes = 8 * 1024 * 1024) {
  if (!file) return { ok: false, reason: 'no-file' };
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(file.type)) return { ok: false, reason: 'unsupported-type' };
  if (!Number.isFinite(file.size) || file.size <= 0 || file.size > maxBytes) return { ok: false, reason: 'invalid-size' };
  return { ok: true };
}
