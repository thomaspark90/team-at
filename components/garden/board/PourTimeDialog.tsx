'use client';

import { useState } from 'react';
import type { BrewType, DripRecipe, StoreId } from '@/lib/types';
import { defaultStarts, sameStarts } from '@/lib/garden/pour-time';
import { draftOf, poursOf, setPourCount, type QuickDraft } from '@/lib/garden/recipe-quick-edit';
import { saveRecipeDraft } from '@/lib/garden/recipe-save';
import PourCountField from '@/components/garden/PourCountField';
import PourTimeEditor from '@/components/garden/PourTimeEditor';
import { CloseButton } from '@/components/nav/CloseLink';
import { toast } from '@/components/Toast';

// 푸어 시각 창(2026-12-17 대표 결정 시안 A) — 추출 화면의 「푸어 시각 정하기」로 연다. 시각이 없는 레시피라 시작값을 채워 두고 연다.
export default function PourTimeDialog({
  store,
  beanKey,
  bean,
  brewType,
  recipe,
  baseMesh,
  isFallback,
  staff,
  onClose,
  onSaved,
}: {
  store: StoreId;
  beanKey: string;
  bean: string;
  brewType: BrewType;
  recipe: DripRecipe;
  baseMesh: number | null; // 이 지점 현재 분쇄도
  isFallback: boolean; // 판교 화면의 양재천 대체 레시피 — 저장하면 판교 레시피가 새로 생긴다
  staff: string;
  onClose: () => void;
  onSaved: (r: DripRecipe) => void;
}) {
  const [orig] = useState(() => draftOf(recipe, baseMesh));
  const [start] = useState<QuickDraft>(() => ({ ...orig, starts: orig.starts ?? defaultStarts(orig.pourCount ?? 1, orig.timeSec) }));
  const [draft, setDraft] = useState(start);
  const [saving, setSaving] = useState(false);
  const touched = draft.pourCount !== start.pourCount || !sameStarts(draft.starts, start.starts);

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      onSaved(await saveRecipeDraft({ store, beanKey, bean, brewType, recipe, draft, orig, staff }));
      toast(`${bean} ${brewType.toUpperCase()} 푸어 시각을 정했어요.`);
      onClose();
    } catch (e) {
      toast((e as Error).message, 'error');
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="푸어 시작 시각"
      style={{ position: 'fixed', inset: 0, zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12, background: 'rgb(0 0 0 / 0.5)' }}
    >
      <div className="ta-card text-foreground" style={{ width: 'min(404px, 100%)', maxHeight: '100%', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <h2 className="text-title font-medium" style={{ margin: 0 }}>
            푸어 시작 시각
          </h2>
          <CloseButton onClick={onClose} label="닫기" />
        </div>
        <PourCountField value={draft.pourCount} onPick={(n) => setDraft((d) => setPourCount(d, n))} />
        <PourTimeEditor
          bare
          starts={draft.starts}
          count={draft.pourCount ?? 0}
          total={draft.timeSec}
          waters={(poursOf(recipe, draft) ?? []).map((p) => p.water)}
          onChange={(starts) => setDraft((d) => ({ ...d, starts }))}
        />
        {isFallback && <span className="text-caption text-muted-foreground">저장하면 판교 레시피가 새로 생겨요</span>}
        <div className="ta-sheet-foot" style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="ta-btn" style={{ height: 44 }} disabled={!touched || saving} onClick={() => setDraft(start)}>
            되돌리기
          </button>
          <button type="button" className="ta-btn-primary" style={{ height: 44, flex: 1 }} disabled={saving} onClick={save}>
            {saving ? '저장 중…' : '레시피 저장'}
          </button>
        </div>
      </div>
    </div>
  );
}
