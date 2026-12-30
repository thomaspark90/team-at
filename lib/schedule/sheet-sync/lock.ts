import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { StoreId } from '@/lib/types';

// 시트가 연결된 지점은 계획을 앱에서 고치지 못한다(2026-12-30 대표 결정) — 계획의 기준은 구글 시트 하나.
// 앱에서 고친 계획은 다음 동기화(매일 06:00 · 홈 「새로고침」) 때 시트 값으로 돌아가, 그 사이 공유 · 배포한 내용과 어긋났다.
// 막는 것은 운영진이 계획을 직접 쓰는 길(칸 고치기 · 지난주 복사 · 하루 복사 · 주 템플릿 · 고정 패턴 · 사진 읽기)이다.
// 실제 근무 기록 · 추가근무 · 근무 정리 · 직원 교대 요청은 그대로다. 시트 동기화(run.ts)는 이 길을 거치지 않는다.
export const PLAN_LOCKED_MESSAGE = '이 지점의 계획은 구글 시트에서 고칩니다. 시트를 고친 뒤 홈의 「새로고침」을 누르면 바로 반영됩니다.';

/** 시트가 연결된(켜 둔) 지점이면 막는 응답, 아니면 null */
export async function planLocked(svc: SupabaseClient, store: StoreId): Promise<NextResponse | null> {
  const { data } = await svc.from('schedule_sheet_sources').select('store').eq('store', store).eq('enabled', true).maybeSingle();
  return data ? NextResponse.json({ error: PLAN_LOCKED_MESSAGE, planLocked: true }, { status: 409 }) : null;
}
