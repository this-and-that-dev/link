import MonitorDashboard from '@/components/MonitorDashboard';

export default function Home() {
  return (
    <main className="container">
      <header className="header">
        <p className="eyebrow">NEXT.JS API MONITOR</p>
        <h1>TPS + Internal API Call Dashboard</h1>
        <p>
          브라우저에서 타겟 Next.js 사이트가 호출한 API를 수집해 TPS/지연시간/에러율을 표로 보여줍니다.
        </p>
      </header>

      <section className="panel setup">
        <h2>1) 타겟 Next.js 프로젝트에 스크립트 추가</h2>
        <pre>
{`// app/layout.tsx 예시
import Script from 'next/script';

<Script
  src="http://localhost:3000/next-api-monitor.js"
  data-project="my-next-app"
  data-collector="http://localhost:3000/api/ingest"
  strategy="beforeInteractive"
/>`}
        </pre>
        <p className="note">
          data-project: 프로젝트 식별자, data-collector: 이 모니터 서버의 수집 endpoint
        </p>
      </section>

      <MonitorDashboard />
    </main>
  );
}
