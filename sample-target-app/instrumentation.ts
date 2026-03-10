/* eslint-disable no-var */

declare global {
  var __monitorFetchPatched: boolean | undefined;
}

function toPath(input: string) {
  try {
    const parsed = new URL(input);
    return parsed.pathname;
  } catch {
    return input;
  }
}

function safeNow() {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

export async function register() {
  const collector = process.env.MONITOR_COLLECTOR_URL;
  const project = process.env.MONITOR_PROJECT ?? 'sample-target-app';

  if (!collector || global.__monitorFetchPatched) {
    return;
  }

  const originalFetch = globalThis.fetch.bind(globalThis);

  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const requestUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

    if (requestUrl.includes(collector)) {
      return originalFetch(input, init);
    }

    const method = (init?.method ?? (typeof input !== 'string' && !(input instanceof URL) ? input.method : 'GET')).toUpperCase();
    const started = safeNow();

    try {
      const response = await originalFetch(input, init);
      const durationMs = safeNow() - started;

      void originalFetch(collector, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: {
            project,
            timestamp: Date.now(),
            source: 'server',
            page: 'server-fetch',
            method,
            url: requestUrl,
            path: toPath(requestUrl),
            status: response.status,
            durationMs
          }
        })
      }).catch(() => undefined);

      return response;
    } catch (error) {
      const durationMs = safeNow() - started;

      void originalFetch(collector, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: {
            project,
            timestamp: Date.now(),
            source: 'server',
            page: 'server-fetch',
            method,
            url: requestUrl,
            path: toPath(requestUrl),
            status: 0,
            durationMs
          }
        })
      }).catch(() => undefined);

      throw error;
    }
  };

  global.__monitorFetchPatched = true;
}
