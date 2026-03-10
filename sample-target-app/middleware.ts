import { NextResponse } from 'next/server';
import type { NextFetchEvent, NextRequest } from 'next/server';

const collector = process.env.MONITOR_COLLECTOR_URL;
const project = process.env.MONITOR_PROJECT ?? 'sample-target-app';

function shouldTrack(pathname: string) {
  if (pathname.startsWith('/_next')) return false;
  if (pathname.startsWith('/favicon')) return false;
  if (pathname.startsWith('/api/ingest')) return false;
  return true;
}

export function middleware(request: NextRequest, event: NextFetchEvent) {
  const pathname = request.nextUrl.pathname;

  if (collector && shouldTrack(pathname)) {
    event.waitUntil(
      fetch(collector, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: {
            project,
            timestamp: Date.now(),
            source: 'server',
            page: pathname,
            method: request.method,
            url: request.url,
            path: pathname,
            status: 0,
            durationMs: 0
          }
        })
      }).catch(() => undefined)
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)']
};
