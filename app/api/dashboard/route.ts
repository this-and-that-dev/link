import { NextResponse } from 'next/server';
import { getDashboardData } from '@/lib/monitor-store';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const project = searchParams.get('project') ?? undefined;

  return NextResponse.json(getDashboardData(project));
}
