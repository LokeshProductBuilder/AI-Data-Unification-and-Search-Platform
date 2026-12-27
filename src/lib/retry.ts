export interface RetryOptions {
  /** Whether the error is temporary and worth another attempt. */
  isRetryable: (err: unknown) => boolean;
  /** Server-requested wait in ms (e.g. from `Retry-After`), if there was one. */
  retryAfterMs?: (err: unknown) => number | null;
  attempts?: number;
  baseDelayMs?: number;
}

// Waits longer than this are left to the background job's own retries rather
// than holding the sync step open.
const MAX_WAIT_MS = 30_000;

export function isTransientStatus(status: number | undefined): boolean {
  return status === 408 || status === 429 || (status ?? 0) >= 500;
}

/** Run `fn`, retrying temporary failures with exponential backoff. */
export async function withRetry<T>(
  fn: () => Promise<T>,
  { isRetryable, retryAfterMs, attempts = 4, baseDelayMs = 1000 }: RetryOptions,
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (attempt >= attempts || !isRetryable(err)) throw err;

      const backoff = baseDelayMs * 2 ** (attempt - 1) * (1 + Math.random() / 2);
      const wait = Math.max(backoff, retryAfterMs?.(err) ?? 0);
      if (wait > MAX_WAIT_MS) throw err;
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
}
