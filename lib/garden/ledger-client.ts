import type { BeanMeta, DripRecipe, PurchaseRecord } from '@/lib/types';
import type { GrinderProfiles } from '@/lib/grinder-calibration';
import type { AlignmentEvent } from '@/lib/grinder-alignments';

// 필터커피 장부 데이터 — 묶음 API(/api/garden-ledger) 한 번으로 읽고, 마지막 응답을 메모리에 들고 있는다.
// 다른 화면(레시피 보드·평가 모아보기 등)에 다녀와 장부로 돌아오면 이 값으로 즉시 그린 뒤 새 응답으로 조용히 바꾼다.
// 메모리에만 둔다(기기 저장 안 함) — 매입가가 들어 있어, 새로 고침·로그아웃 뒤에는 남지 않게.

export type LedgerData = {
  purchases: PurchaseRecord[];
  recipes: DripRecipe[];
  beans: BeanMeta[];
  grinderProfiles: GrinderProfiles;
  alignments: AlignmentEvent[];
};

let last: LedgerData | null = null;

/** 직전에 받아 둔 장부 — 없으면 null */
export const cachedLedger = (): LedgerData | null => last;

/** 서버에서 새로 읽는다. 실패하면 던진다(호출부가 알림 처리) */
export async function loadLedger(): Promise<LedgerData> {
  const res = await fetch('/api/garden-ledger', { cache: 'no-store' });
  if (!res.ok) throw new Error(`ledger ${res.status}`);
  const d = (await res.json()) as Partial<LedgerData>;
  last = {
    purchases: d.purchases ?? [],
    recipes: d.recipes ?? [],
    beans: d.beans ?? [],
    grinderProfiles: d.grinderProfiles ?? {},
    alignments: d.alignments ?? [],
  };
  return last;
}
