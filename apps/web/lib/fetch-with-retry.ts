const RETRY_DELAYS_MS = [300, 1000];

/**
 * Retries GET requests that never got a response (dropped or timed-out connection).
 *
 * Every sign-in and sign-up first does a GET for a CSRF token, so one dropped
 * connection there fails the whole form with "Failed to fetch". Only GETs are
 * retried: a POST may have reached the server even when its response was lost.
 */
export async function fetchWithRetry(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const requestMethod = input instanceof Request ? input.method : 'GET';
  const method = (init?.method ?? requestMethod).toUpperCase();

  for (let attempt = 0; ; attempt++) {
    try {
      return await fetch(input, init);
    } catch (err: unknown) {
      const canRetry =
        method === 'GET' && !init?.signal?.aborted && attempt < RETRY_DELAYS_MS.length;
      if (!canRetry) throw err;
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[attempt]));
    }
  }
}
