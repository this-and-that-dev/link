import { NextResponse } from 'next/server';

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const source = searchParams.get('source') ?? 'unknown';

  await sleep(120 + Math.floor(Math.random() * 140));

  return NextResponse.json({
    source,
    items: [
      { id: 1, name: 'Keyboard' },
      { id: 2, name: 'Mouse' },
      { id: 3, name: 'Monitor' }
    ],
    servedAt: new Date().toISOString()
  });
}
