import { MessengerError } from '../core/types.js';

/** Small helpers shared by the WhatsApp and Instagram adapters. */

export function cut(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(0, max - 1))}…`;
}

/** POST a JSON payload to a Meta Graph API endpoint. */
export async function graphPost(
  fetchFn: typeof fetch,
  url: string,
  token: string,
  payload: unknown,
): Promise<void> {
  let response: Response;
  try {
    response = await fetchFn(url, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    throw new MessengerError(`Graph request failed: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (response.ok) return;

  const raw = await response.text().catch(() => '');
  let detail = raw.slice(0, 200);
  try {
    const json = JSON.parse(raw) as { error?: { message?: string; code?: number } };
    if (json.error?.message) detail = `${json.error.code ?? ''} ${json.error.message}`.trim();
  } catch {
    // Keep the raw text.
  }
  throw new MessengerError(`Graph API ${response.status}: ${detail}`);
}
