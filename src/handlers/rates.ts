import type { Deps } from '../deps.js';
import type { Ctx } from '../core/types.js';
import { ratesMenu } from '../core/menu.js';
import { formatFa, toPersianDigits } from '../lib/digits.js';
import type { CryptoRate, FiatRate } from '../services/rates.js';
import { log } from '../services/logger.js';

const FETCH_ERROR = 'گرفتن قیمت‌ها الان ممکن نشد. چند لحظه بعد دوباره امتحان کن.';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function updatedAt(offsetMinutes: number): string {
  const d = new Date(Date.now() + offsetMinutes * 60_000);
  return `${toPersianDigits(pad2(d.getUTCHours()))}:${toPersianDigits(pad2(d.getUTCMinutes()))}`;
}

function usdPrice(price: number): string {
  const decimals = price >= 100 ? 0 : price >= 1 ? 2 : 4;
  return formatFa(price, { decimals });
}

function changeText(change: number): string {
  const rounded = Math.round(change * 100) / 100;
  const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : '';
  return `${sign}${formatFa(Math.abs(rounded), { decimals: 1 })}٪`;
}

export function renderCrypto(rates: CryptoRate[], offsetMinutes: number): string {
  const lines = rates.map((r) => {
    const change = r.change24h === null ? '' : ` — ۲۴ ساعت: ${changeText(r.change24h)}`;
    return `${r.name} (${r.symbol}): ${usdPrice(r.usd)} دلار${change}`;
  });
  return [
    'قیمت کریپتو به دلار آمریکا:',
    '',
    ...lines,
    '',
    `به‌روزرسانی: ${updatedAt(offsetMinutes)}`,
  ].join('\n');
}

export function renderFiat(rates: FiatRate[], offsetMinutes: number): string {
  const lines = rates.map(
    (r) => `۱ دلار آمریکا = ${formatFa(r.perUsd, { decimals: r.perUsd >= 100 ? 2 : 4 })} ${r.name}`,
  );
  return [
    'نرخ ارز بر پایه‌ی دلار آمریکا:',
    '',
    ...lines,
    '',
    `به‌روزرسانی: ${updatedAt(offsetMinutes)}`,
  ].join('\n');
}

async function showCrypto(ctx: Ctx, deps: Deps): Promise<void> {
  try {
    const rates = await deps.rates.crypto();
    await ctx.show(renderCrypto(rates, deps.config.tzOffsetMinutes), ratesMenu());
  } catch (error) {
    log.warn('Crypto rates failed', error);
    await ctx.show(FETCH_ERROR, ratesMenu());
  }
}

async function showFiat(ctx: Ctx, deps: Deps): Promise<void> {
  try {
    const rates = await deps.rates.fiat();
    await ctx.show(renderFiat(rates, deps.config.tzOffsetMinutes), ratesMenu());
  } catch (error) {
    log.warn('Fiat rates failed', error);
    await ctx.show(FETCH_ERROR, ratesMenu());
  }
}

export async function tapRatesCrypto(ctx: Ctx, deps: Deps): Promise<void> {
  deps.sessions.clear(ctx.userKey);
  await ctx.answer();
  await showCrypto(ctx, deps);
}

export async function tapRatesFiat(ctx: Ctx, deps: Deps): Promise<void> {
  deps.sessions.clear(ctx.userKey);
  await ctx.answer();
  await showFiat(ctx, deps);
}

export async function cmdRates(ctx: Ctx, deps: Deps): Promise<void> {
  await showCrypto(ctx, deps);
}
