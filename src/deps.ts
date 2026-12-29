import type { Config } from './config.js';
import type { Store } from './db/store.js';
import type { RateService } from './services/rates.js';
import type { Sessions } from './core/sessions.js';

export interface Deps {
  config: Config;
  store: Store;
  sessions: Sessions;
  rates: RateService;
}

export function isAdmin(deps: Deps, userId: string | undefined): boolean {
  return userId !== undefined && deps.config.adminIds.includes(userId);
}
