export type ApiCallEvent = {
  id: string;
  project: string;
  timestamp: number;
  source: 'browser' | 'server';
  page: string;
  method: string;
  url: string;
  path: string;
  status: number;
  durationMs: number;
};

export type EndpointSummary = {
  endpoint: string;
  count: number;
  tps1m: number;
  avgMs: number;
  p95Ms: number;
  errorRate: number;
};

const MAX_EVENTS = 5000;
const events: ApiCallEvent[] = [];

export function addEvent(event: ApiCallEvent): void {
  events.unshift(event);
  if (events.length > MAX_EVENTS) {
    events.length = MAX_EVENTS;
  }
}

export function listProjects(): string[] {
  return Array.from(new Set(events.map((event) => event.project))).sort();
}

function safeNumber(value: number, fallback: number) {
  return Number.isFinite(value) ? value : fallback;
}

function percentile95(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }

  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1);
  return sorted[index];
}

export function getDashboardData(project?: string) {
  const all = project ? events.filter((event) => event.project === project) : events;
  const now = Date.now();
  const oneSecondAgo = now - 1000;
  const oneMinuteAgo = now - 60_000;

  const lastSecond = all.filter((event) => event.timestamp >= oneSecondAgo);
  const lastMinute = all.filter((event) => event.timestamp >= oneMinuteAgo);

  const endpointMap = new Map<string, ApiCallEvent[]>();
  for (const event of lastMinute) {
    const key = `${event.method.toUpperCase()} ${event.path}`;
    const bucket = endpointMap.get(key) ?? [];
    bucket.push(event);
    endpointMap.set(key, bucket);
  }

  const endpoints: EndpointSummary[] = Array.from(endpointMap.entries())
    .map(([endpoint, bucket]) => {
      const durations = bucket.map((item) => item.durationMs);
      const errors = bucket.filter((item) => item.status >= 400).length;
      const avgMs = durations.reduce((sum, item) => sum + item, 0) / bucket.length;

      return {
        endpoint,
        count: bucket.length,
        tps1m: safeNumber(bucket.length / 60, 0),
        avgMs: safeNumber(avgMs, 0),
        p95Ms: safeNumber(percentile95(durations), 0),
        errorRate: safeNumber((errors / bucket.length) * 100, 0)
      };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 30);

  return {
    project: project ?? 'ALL',
    currentTps: safeNumber(lastSecond.length, 0),
    avgTps1m: safeNumber(lastMinute.length / 60, 0),
    requestsLastMinute: lastMinute.length,
    totalRequests: all.length,
    recent: all.slice(0, 150),
    endpoints,
    projects: listProjects()
  };
}
