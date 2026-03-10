import type { Metadata } from 'next';
import Script from 'next/script';
import './styles.css';

export const metadata: Metadata = {
  title: 'Sample Target App',
  description: 'Sample app that sends browser/server API telemetry'
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const monitorScript = process.env.MONITOR_SCRIPT_URL ?? 'http://localhost:3000/next-api-monitor.js';
  const collector = process.env.MONITOR_COLLECTOR_URL ?? 'http://localhost:3000/api/ingest';
  const project = process.env.MONITOR_PROJECT ?? 'sample-target-app';

  return (
    <html lang="ko">
      <body>
        <Script
          src={monitorScript}
          data-project={project}
          data-collector={collector}
          strategy="beforeInteractive"
        />
        {children}
      </body>
    </html>
  );
}
