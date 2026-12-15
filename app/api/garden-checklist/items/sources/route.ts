import { NextResponse } from 'next/server';
import { forbid, requireChecklistActor } from '@/lib/checklist/access';
import { archiveSources } from '@/lib/checklist/archive';
import { categoryOf } from '@/lib/checklist/logic';
import { toDraft, type DraftSource } from '@/lib/checklist/drafts';
import { loadCategories, loadItems } from '@/lib/checklist/queries';
import { loadShifts } from '@/lib/checklist/shifts';
import { STORES } from '@/lib/types';

export const runtime = 'nodejs';

// GET — 「여러 개 넣기」에서 고를 목록. 맡은 지점의 지금 쓰는 조 + 예전 목록(2026-12-11 이전). 읽기만 한다.
export async function GET() {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  if (!a.canManageItems) return forbid('체크리스트 관리 담당으로 지정된 지점이 없습니다.');
  const stores = STORES.filter((s) => a.manageStores.includes(s.id));
  try {
    const [items, categories, shifts] = await Promise.all([loadItems(a.svc), loadCategories(a.svc), loadShifts(a.svc)]);
    const live: DraftSource[] = stores.flatMap((s) => {
      const cats = categories.filter((c) => c.store === s.id);
      return shifts
        .filter((d) => d.store === s.id)
        .map((d) => ({
          id: `now:${s.id}:${d.key}`,
          store: s.id,
          shiftType: d.key,
          label: `${s.label} ${d.name}`,
          archived: false,
          drafts: items.filter((i) => i.store === s.id && i.shiftType === d.key && i.active).map((i) => toDraft(i, cats.find((c) => c.id === categoryOf(i, cats))?.name)),
        }));
    });
    return NextResponse.json({ sources: [...archiveSources(stores), ...live.filter((s) => s.drafts.length)] });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
