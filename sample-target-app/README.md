# Sample Target Next.js App

모니터 서버로 브라우저/서버 API 호출을 보내는 샘플 앱입니다.

## 실행

```bash
cp .env.example .env.local
npm install
npm run dev
```

- 샘플 앱: `http://localhost:3001`
- 모니터 앱: `http://localhost:3000`

## 포함된 계측

- `app/layout.tsx`: 브라우저 스크립트 삽입 (`next-api-monitor.js`)
- `middleware.ts`: 페이지/API 진입 요청 로깅
- `instrumentation.ts`: 서버 `fetch` 전역 후킹

## 기대 동작

1. 페이지 진입 시 서버 컴포넌트가 `/api/products` 호출
2. 버튼 클릭 시 브라우저에서 `/api/products` 호출
3. 모니터 대시보드에서 `source=server/browser` 모두 확인
