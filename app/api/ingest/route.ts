import { NextResponse } from 'next/server';
import { addEvent, type ApiCallEvent } from '@/lib/monitor-store';

type IncomingEvent = Partial<ApiCallEvent>;

type Payload = {
  event?: IncomingEvent;
  events?: IncomingEvent[];
};

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

function toNumber(value: unknown, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function normalizeEvent(input: IncomingEvent): ApiCallEvent | null {
  if (!input.project || !input.method || !input.path) {
    return null;
  }

  return {
    id: String(input.id ?? crypto.randomUUID()),
    project: String(input.project),
    timestamp: toNumber(input.timestamp, Date.now()),
    source: input.source === 'server' ? 'server' : 'browser',
    page: String(input.page ?? ''),
    method: String(input.method).toUpperCase(),
    url: String(input.url ?? input.path),
    path: String(input.path),
    status: toNumber(input.status, 0),
    durationMs: toNumber(input.durationMs, 0)
  };
}

export async function POST(request: Request) {
  let body: Payload;

  try {
    body = (await request.json()) as Payload;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400, headers: corsHeaders });
  }

  const incoming = body.events ?? (body.event ? [body.event] : []);
  if (incoming.length === 0) {
    return NextResponse.json({ error: 'No event payload' }, { status: 400, headers: corsHeaders });
  }

  let accepted = 0;
  for (const item of incoming) {
    const normalized = normalizeEvent(item);
    if (!normalized) {
      continue;
    }

    addEvent(normalized);
    accepted += 1;
  }

  if (accepted === 0) {
    return NextResponse.json({ error: 'No valid events' }, { status: 400, headers: corsHeaders });
  }

  return NextResponse.json({ ok: true, accepted }, { headers: corsHeaders });
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders });
}
