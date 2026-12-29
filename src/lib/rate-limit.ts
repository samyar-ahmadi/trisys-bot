/**
 * In-memory sliding window rate limiter: at most `max` actions per window per key.
 */

export class RateLimiter {
  private readonly hits = new Map<string, number[]>();
  private lastPrune = 0;

  constructor(
    private readonly windowMs: number,
    private readonly max: number,
  ) {}

  /** True when the key may act now; records the action. */
  check(key: string | number, now: number = Date.now()): boolean {
    this.prune(now);
    const k = String(key);
    const cutoff = now - this.windowMs;
    const list = (this.hits.get(k) ?? []).filter((t) => t > cutoff);
    if (list.length >= this.max) {
      this.hits.set(k, list);
      return false;
    }
    list.push(now);
    this.hits.set(k, list);
    return true;
  }

  /** Milliseconds until the key may act again, or 0. */
  retryAfter(key: string | number, now: number = Date.now()): number {
    const list = this.hits.get(String(key));
    if (!list || list.length < this.max) return 0;
    const first = list[0] ?? now;
    return Math.max(0, this.windowMs - (now - first));
  }

  private prune(now: number): void {
    if (now - this.lastPrune < this.windowMs * 10) return;
    this.lastPrune = now;
    const cutoff = now - this.windowMs;
    for (const [key, list] of this.hits) {
      if (list.length === 0 || list[list.length - 1]! <= cutoff) this.hits.delete(key);
    }
  }

  reset(): void {
    this.hits.clear();
  }
}
