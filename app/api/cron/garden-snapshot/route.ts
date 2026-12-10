import { NextResponse } from 'next/server';
import { takeSnapshot } from '@/lib/garden/snapshots';

export const runtime = 'nodejs';
export const maxDuration = 60;

// 필터커피 주간 백업(타임머신) — 매주 일요일 23시 KST(= 일 14시 UTC, vercel.json crons).
// 레시피 · 발주 · 추출 평가 전체를 한 파일로 남긴다(lib/garden/snapshots.ts). 인증은 Vercel 크론의 CRON_SECRET.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: '인증 실패' }, { status: 401 });
  }
  const path = await takeSnapshot('weekly');
  return NextResponse.json({ ok: true, path });
}
