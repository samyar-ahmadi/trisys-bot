/** Which input the bot expects from a user next. Stored in memory. */
export type Mode = 'keyboard' | 'date' | 'note:add' | 'note:search' | 'rem:add';

export class Sessions {
  private readonly modes = new Map<string, Mode>();

  set(userKey: string, mode: Mode): void {
    this.modes.set(userKey, mode);
  }

  get(userKey: string): Mode | undefined {
    return this.modes.get(userKey);
  }

  clear(userKey: string): void {
    this.modes.delete(userKey);
  }
}
