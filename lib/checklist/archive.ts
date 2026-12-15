import type { StoreId } from '@/lib/types';
import archive from './archive-2026-12-11.json';
import type { DraftSource, ItemDraft } from './drafts';

// 2026-12-11 에 비우기 전 목록(사용 중이던 167개) — 설정 화면 「여러 개 넣기」에서 골라 담는 후보로만 쓴다. DB 에는 없다.
// 원본 카테고리 이름에 붙어 있던 시각(「커피 세팅 · 평일 7:30」)은 업무 시간으로 옮겼다.

type Row = ItemDraft & { store: StoreId; shiftType: string };
const SHIFT_NAME: Record<string, string> = { open: '오픈', close: '마감' };

export function archiveSources(stores: { id: StoreId; label: string }[]): DraftSource[] {
  return stores.flatMap(({ id, label }) =>
    Object.keys(SHIFT_NAME).map((key) => ({
      id: `old:${id}:${key}`,
      store: id,
      shiftType: key,
      label: `예전 목록 · ${label} ${SHIFT_NAME[key]}`,
      archived: true,
      drafts: (archive as Row[]).filter((r) => r.store === id && r.shiftType === key).map(({ store: _s, shiftType: _t, ...d }) => d),
    })),
  );
}
