# Next.js TPS / API Call Monitor

타겟 Next.js 프로젝트의 브라우저 API 호출 + 서버 내부 fetch 호출을 수집해서 TPS와 성능 지표를 표로 보여주는 모니터링 웹사이트입니다.

## 모니터 서버 실행

```bash
npm install
npm run dev
```

- 모니터 대시보드: `http://localhost:3000`
- 수집 API: `POST http://localhost:3000/api/ingest`

## 타겟 Next.js 앱 연동 (기존 프로젝트)

### 1) 브라우저 수집 스크립트 삽입 (`app/layout.tsx`)

```tsx
import Script from 'next/script';

<Script
  src="http://localhost:3000/next-api-monitor.js"
  data-project="my-next-app"
  data-collector="http://localhost:3000/api/ingest"
  strategy="beforeInteractive"
/>
```

### 2) middleware 추가 (`middleware.ts`)

```ts
import { NextResponse } from 'next/server';
import type { NextFetchEvent, NextRequest } from 'next/server';

const collector = process.env.MONITOR_COLLECTOR_URL;
const project = process.env.MONITOR_PROJECT ?? 'my-next-app';

export function middleware(request: NextRequest, event: NextFetchEvent) {
  const pathname = request.nextUrl.pathname;

  if (collector && !pathname.startsWith('/_next')) {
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
```

### 3) 서버 fetch 훅 추가 (`instrumentation.ts`)

```ts
/* eslint-disable no-var */
declare global {
  var __monitorFetchPatched: boolean | undefined;
}

function toPath(input: string) {
  try {
    return new URL(input).pathname;
  } catch {
    return input;
  }
}

export async function register() {
  const collector = process.env.MONITOR_COLLECTOR_URL;
  const project = process.env.MONITOR_PROJECT ?? 'my-next-app';
  if (!collector || global.__monitorFetchPatched) return;

  const originalFetch = globalThis.fetch.bind(globalThis);

  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const requestUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (requestUrl.includes(collector)) return originalFetch(input, init);

    const method = (init?.method ?? 'GET').toUpperCase();
    const started = performance.now();

    try {
      const response = await originalFetch(input, init);
      const durationMs = performance.now() - started;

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
      const durationMs = performance.now() - started;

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
```

### 4) 타겟 앱 환경변수

```bash
MONITOR_PROJECT=my-next-app
MONITOR_COLLECTOR_URL=http://localhost:3000/api/ingest
```

## 샘플 타겟 앱

`sample-target-app` 폴더에 샘플 Next.js 앱을 만들어뒀습니다.

```bash
cd sample-target-app
cp .env.example .env.local
npm install
npm run dev
```

- 샘플 앱: `http://localhost:3001`
- 모니터 앱: `http://localhost:3000`

페이지 진입 + 버튼 클릭 시, 모니터 대시보드에서 `source=server`와 `source=browser` 호출을 함께 볼 수 있습니다.

## 대시보드 지표

- Current TPS (최근 1초 요청 수)
- Avg TPS (최근 1분 평균)
- Endpoint 표: Count / TPS(1m) / Avg / P95 / Error%
- Recent API Calls 표: Time / Project / Source / Method / Path / Status / Duration / Page

## 주의

- 현재 저장소는 메모리 기반이라 서버 재시작 시 데이터가 초기화됩니다.
- 운영에서는 Redis/Postgres/Kafka 등 영속 저장소로 교체하세요.
