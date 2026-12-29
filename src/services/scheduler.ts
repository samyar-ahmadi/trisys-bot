import type { Store, ReminderRow } from '../db/store.js';
import type { Config } from '../config.js';
import type { Keyboard } from '../core/types.js';
import { MessengerError } from '../core/types.js';
import { formatDateTime, nextOccurrence } from '../lib/time.js';
import { mainMenu } from '../core/menu.js';
import { log } from './logger.js';

interface SchedulerOptions {
  store: Store;
  config: Config;
  /** Sends a message to a user key on the right platform. */
  send: (userKey: string, text: string, keyboard?: Keyboard) => Promise<void>;
  intervalMs?: number;
  now?: () => number;
}

/** Sends due reminders on a timer and reschedules repeating ones. */
export class ReminderScheduler {
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private readonly intervalMs: number;
  private readonly now: () => number;

  constructor(private readonly options: SchedulerOptions) {
    this.intervalMs = options.intervalMs ?? 10_000;
    this.now = options.now ?? Date.now;
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => void this.tick(), this.intervalMs);
    void this.tick();
    log.info(`Reminder scheduler started (every ${this.intervalMs / 1000}s)`);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Send every reminder that is due. Returns how many were delivered. */
  async tick(): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    let delivered = 0;
    try {
      const due = this.options.store.dueReminders(this.now());
      for (const reminder of due) {
        const ok = await this.deliver(reminder);
        if (ok) delivered += 1;
        if (ok && reminder.recurrence !== 'none') {
          const next = nextOccurrence(reminder.recurrence, reminder.due_at, this.options.config.tzOffsetMinutes);
          this.options.store.rescheduleReminder(reminder.id, next);
        } else {
          this.options.store.completeReminder(reminder.id);
        }
      }
    } catch (error) {
      log.error('Reminder tick failed', error);
    } finally {
      this.running = false;
    }
    return delivered;
  }

  private async deliver(reminder: ReminderRow): Promise<boolean> {
    const when = formatDateTime(reminder.due_at, this.options.config.tzOffsetMinutes);
    const text = `یادآور: ${when}\n\n${reminder.message}`;
    try {
      await this.options.send(reminder.user_key, text, mainMenu());
      return true;
    } catch (error) {
      if (error instanceof MessengerError && error.blocked) {
        this.options.store.setBlocked(reminder.user_key, true);
        log.info(`Reminder ${reminder.id}: user ${reminder.user_key} blocked the bot`);
      } else {
        log.warn(`Reminder ${reminder.id} was not delivered`, error);
      }
      return false;
    }
  }
}
