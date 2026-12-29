/**
 * Exchange rates from two free, key-less public APIs:
 * - CoinGecko simple price for crypto in USD
 * - open.er-api.com for fiat rates against USD
 * Results are cached in memory so a slow API is not hit on every tap.
 */

export interface CryptoRate {
  id: string;
  symbol: string;
  name: string;
  usd: number;
  change24h: number | null;
}

export interface FiatRate {
  code: string;
  name: string;
  perUsd: number;
}

const CRYPTO_COINS: { id: string; symbol: string; name: string }[] = [
  { id: 'bitcoin', symbol: 'BTC', name: 'بیت‌کوین' },
  { id: 'ethereum', symbol: 'ETH', name: 'اتریوم' },
  { id: 'tether', symbol: 'USDT', name: 'تتر' },
  { id: 'the-open-network', symbol: 'TON', name: 'تون‌کوین' },
];

const FIAT_CODES: { code: string; name: string }[] = [
  { code: 'EUR', name: 'یورو' },
  { code: 'GBP', name: 'پوند انگلیس' },
  { code: 'TRY', name: 'لیر ترکیه' },
  { code: 'AED', name: 'درهم امارات' },
  { code: 'JPY', name: 'ین ژاپن' },
  { code: 'CNY', name: 'یوان چین' },
];

const CRYPTO_URL =
  'https://api.coingecko.com/api/v3/simple/price?ids=' +
  CRYPTO_COINS.map((c) => c.id).join(',') +
  '&vs_currencies=usd&include_24hr_change=true';
const FIAT_URL = 'https://open.er-api.com/v6/latest/USD';

const CRYPTO_TTL_MS = 60_000;
const FIAT_TTL_MS = 10 * 60_000;

interface CacheEntry<T> {
  at: number;
  data: T;
}

export class RateService {
  private cryptoCache: CacheEntry<CryptoRate[]> | null = null;
  private fiatCache: CacheEntry<FiatRate[]> | null = null;

  constructor(
    private readonly fetchFn: typeof fetch = fetch,
    private readonly now: () => number = Date.now,
  ) {}

  async crypto(): Promise<CryptoRate[]> {
    const cached = this.cryptoCache;
    if (cached && this.now() - cached.at < CRYPTO_TTL_MS) return cached.data;
    try {
      const json = (await this.getJson(CRYPTO_URL)) as Record<
        string,
        { usd?: number; usd_24h_change?: number }
      >;
      const data: CryptoRate[] = [];
      for (const coin of CRYPTO_COINS) {
        const row = json[coin.id];
        if (!row || typeof row.usd !== 'number') continue;
        data.push({
          ...coin,
          usd: row.usd,
          change24h: typeof row.usd_24h_change === 'number' ? row.usd_24h_change : null,
        });
      }
      if (data.length === 0) throw new Error('Empty crypto response');
      this.cryptoCache = { at: this.now(), data };
      return data;
    } catch (error) {
      if (cached) return cached.data;
      throw error;
    }
  }

  async fiat(): Promise<FiatRate[]> {
    const cached = this.fiatCache;
    if (cached && this.now() - cached.at < FIAT_TTL_MS) return cached.data;
    try {
      const json = (await this.getJson(FIAT_URL)) as {
        result?: string;
        rates?: Record<string, number>;
      };
      if (json.result !== 'success' || !json.rates) throw new Error('Bad fiat response');
      const data: FiatRate[] = [];
      for (const item of FIAT_CODES) {
        const rate = json.rates[item.code];
        if (typeof rate === 'number') data.push({ ...item, perUsd: rate });
      }
      if (data.length === 0) throw new Error('Empty fiat response');
      this.fiatCache = { at: this.now(), data };
      return data;
    } catch (error) {
      if (cached) return cached.data;
      throw error;
    }
  }

  private async getJson(url: string): Promise<unknown> {
    const response = await this.fetchFn(url, {
      headers: { accept: 'application/json', 'user-agent': 'fa-bot/0.1 (+https://github.com/samyar-ahmadi)' },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status} from ${new URL(url).host}`);
    return response.json();
  }
}
