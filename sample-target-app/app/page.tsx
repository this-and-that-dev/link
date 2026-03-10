import { headers } from 'next/headers';
import ClientApiButton from '../components/ClientApiButton';

async function loadOnServer() {
  const host = (await headers()).get('host') ?? 'localhost:3001';
  const protocol = host.startsWith('localhost') ? 'http' : 'https';
  const url = `${protocol}://${host}/api/products?source=server-component`;

  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) {
    return { items: [], source: 'server-component', error: true };
  }

  return res.json();
}

export default async function Home() {
  const data = await loadOnServer();

  return (
    <main style={{ maxWidth: 720, margin: '0 auto', padding: 24, color: '#f3f7ff' }}>
      <h1>Sample Target Next.js App</h1>
      <p>페이지 진입 시 서버 컴포넌트에서 API를 호출하고, 버튼 클릭 시 브라우저 API를 호출합니다.</p>
      <ClientApiButton />
      <pre style={{ marginTop: 18, background: '#112043', padding: 12, borderRadius: 8 }}>
        {JSON.stringify(data, null, 2)}
      </pre>
    </main>
  );
}
