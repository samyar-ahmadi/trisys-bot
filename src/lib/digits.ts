/**
 * Digit helpers: Persian (۰–۹), Arabic-Indic (٠–٩) and Latin (0–9).
 */

export const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
export const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
export const LATIN_DIGITS = '0123456789';

export type DigitTarget = 'persian' | 'arabic' | 'latin';

const TARGETS: Record<DigitTarget, string> = {
  persian: PERSIAN_DIGITS,
  arabic: ARABIC_DIGITS,
  latin: LATIN_DIGITS,
};

const DIGIT_INDEX = new Map<string, number>();
for (let i = 0; i < 10; i++) {
  DIGIT_INDEX.set(PERSIAN_DIGITS[i], i);
  DIGIT_INDEX.set(ARABIC_DIGITS[i], i);
  DIGIT_INDEX.set(LATIN_DIGITS[i], i);
}

/** Numeric value of any Persian, Arabic-Indic or Latin digit. -1 for other characters. */
export function digitValue(ch: string): number {
  return DIGIT_INDEX.get(ch) ?? -1;
}

/** Replace every digit in the text with the target set. */
export function convertDigits(text: string, target: DigitTarget): string {
  const map = TARGETS[target];
  let out = '';
  for (const ch of text) {
    const value = DIGIT_INDEX.get(ch);
    out += value === undefined ? ch : map[value];
  }
  return out;
}

/** Convert Latin digits to Persian digits. */
export function toPersianDigits(value: string | number): string {
  return convertDigits(String(value), 'persian');
}

/** Convert Persian and Arabic-Indic digits to Latin digits. */
export function toLatinDigits(value: string): string {
  return convertDigits(value, 'latin');
}

/** Parse a number written with Persian, Arabic-Indic or Latin digits (commas and spaces allowed). */
export function parseNumber(value: string): number | null {
  const clean = toLatinDigits(value).replace(/[٬,\s\u200c]/g, '').replace(/٫/g, '.');
  if (!/^-?\d+(\.\d+)?$/.test(clean)) return null;
  const n = Number(clean);
  return Number.isFinite(n) ? n : null;
}

/** Format a number with Persian digits and optional thousands separators. */
export function formatFa(value: number, options: { decimals?: number; group?: boolean } = {}): string {
  const { decimals, group = true } = options;
  const text = new Intl.NumberFormat('en-US', {
    maximumFractionDigits: decimals ?? 2,
    minimumFractionDigits: decimals ?? 0,
    useGrouping: group,
  }).format(value);
  return toPersianDigits(text);
}
