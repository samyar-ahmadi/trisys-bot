type Level = 'info' | 'warn' | 'error';

function write(level: Level, message: string, extra?: unknown): void {
  const time = new Date().toISOString();
  const line = `[${time}] ${level.toUpperCase()} ${message}`;
  if (extra === undefined) {
    if (level === 'error') console.error(line);
    else console.log(line);
  } else {
    if (level === 'error') console.error(line, extra);
    else console.log(line, extra);
  }
}

export const log = {
  info: (message: string, extra?: unknown) => write('info', message, extra),
  warn: (message: string, extra?: unknown) => write('warn', message, extra),
  error: (message: string, extra?: unknown) => write('error', message, extra),
};

/** Remove the bot token from text that may be logged. */
export function redact(text: string, token: string): string {
  return token ? text.split(token).join('<token>') : text;
}
