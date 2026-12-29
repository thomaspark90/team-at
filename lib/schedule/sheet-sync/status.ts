import type { SupabaseClient } from '@supabase/supabase-js';
import type { StoreId } from '@/lib/types';

// 근무표 화면 상태 줄에 보일 시트 반영 상태(2026-12-29) — 이 지점 계획의 기준 시트 주소와 마지막 동기화.
// 시트를 연결하지 않은(또는 꺼 둔) 지점은 null — 화면은 예전처럼 앱에서 채우는 것으로 본다.
export interface SheetStatus {
  url: string;
  ranAt: string | null; // 마지막 동기화 시각(ISO). 아직 한 번도 안 돌았으면 null
  ok: boolean; // 마지막 동기화가 성공했는가
}

export async function sheetStatus(svc: SupabaseClient, store: StoreId): Promise<SheetStatus | null> {
  const { data: src } = await svc.from('schedule_sheet_sources').select('spreadsheet_id').eq('store', store).eq('enabled', true).maybeSingle();
  if (!src) return null;
  const { data: run } = await svc.from('schedule_sheet_sync_runs').select('ran_at, ok').eq('store', store).order('ran_at', { ascending: false }).limit(1).maybeSingle();
  return { url: `https://docs.google.com/spreadsheets/d/${src.spreadsheet_id}`, ranAt: (run?.ran_at as string | undefined) ?? null, ok: run ? !!run.ok : true };
}
