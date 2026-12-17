'use client';

import { useMemo, useState } from 'react';
import type { BrewFeedback, BrewType, DripRecipe, StoreId } from '@/lib/types';
import { STORES } from '@/lib/types';
import { honorific } from '@/lib/staff/names';
import { brewOnStyle } from '@/lib/garden/brew-colors';
import { saveRecipeDraft } from '@/lib/garden/recipe-save';
import { defaultStarts } from '@/lib/garden/pour-time';
import { QUICK_FIELDS, bump, canEditWater, draftOf, poursOf, quickChanges, setPourCount, type QuickDraft, type QuickField } from '@/lib/garden/recipe-quick-edit';
import PourCountField from '@/components/garden/PourCountField';
import PourRows from '@/components/garden/PourRows';
import RecipeOpinions from '@/components/garden/RecipeOpinions';
import StepField from '@/components/garden/StepField';
import { TextToggle } from '@/components/garden/BrewFeedbackPanel';
import { CloseButton } from '@/components/nav/CloseLink';
import { toast } from '@/components/Toast';

// 레시피 수정 창(2026-12-17 대표 결정 시안 1) — 카드 한 장에서 기본값 → 푸어링 → 의견(접힘)을 아래로 스크롤하며 고친다.
// 묶음은 진한 괘선으로만 나누고, 되돌리기 · 저장은 아래에 고정. 옆에 두던 레시피 카드는 같은 숫자가 겹쳐 뺐다.
// 값 계산은 lib/garden/recipe-quick-edit.ts. 저장은 필터커피 탭과 같은 API(이력·알림 동일).
// isNew — 아직 없는 레시피를 처음 만드는 '레시피 설정'(2026-11-25): recipe 는 시작값(lib/garden/starter-recipe.ts)이고,
// 의견을 숨기며 값을 안 바꿔도 저장할 수 있다.

const FIELDS: QuickField[] = ['doseG', 'waterG', 'tempC', 'mesh', 'timeSec', 'bypassG'];
const BREW_TYPES: BrewType[] = ['hot', 'ice'];

export default function RecipeQuickEdit({
  store,
  beanKey,
  bean,
  label,
  brewType,
  onBtChange,
  recipe,
  baseMesh,
  isFallback,
  isNew = false,
  feedback,
  staffNames,
  staff,
  onPickStaff,
  onClose,
  onSaved,
}: {
  store: StoreId;
  beanKey: string;
  bean: string;
  label: string; // 화면에 보일 이름 — 같은 원두의 발주분이 함께 있으면 접미사가 붙는다
  brewType: BrewType;
  onBtChange: (bt: BrewType) => void;
  recipe: DripRecipe;
  baseMesh: number | null; // 이 지점 현재 분쇄도 — 없으면 분쇄도 조절 숨김
  isFallback: boolean; // 판교 화면의 양재천 대체 레시피 — 저장하면 판교 레시피가 새로 생긴다
  isNew?: boolean; // 아직 저장된 적 없는 레시피 — recipe 는 시작값
  feedback: BrewFeedback[]; // 이 원두·타입·지점 의견 전체
  staffNames: string[];
  staff: string; // 들어올 때 고른 이름 — 비어 있으면 여기서 고른다
  onPickStaff: (name: string) => void;
  onClose: () => void;
  onSaved: (r: DripRecipe) => void;
}) {
  // 저장하면 새 버전의 recipe 가 내려와 시작값이 바뀐다 — 조절값도 그때 다시 맞춘다
  const orig = useMemo(() => draftOf(recipe, baseMesh), [recipe, baseMesh]);
  const [edit, setEdit] = useState<{ from: QuickDraft; draft: QuickDraft }>({ from: orig, draft: orig });
  const draft = edit.from === orig ? edit.draft : orig;
  const setDraft = (f: (d: QuickDraft) => QuickDraft) => setEdit((e) => ({ from: orig, draft: f(e.from === orig ? e.draft : orig) }));
  const [saving, setSaving] = useState(false);
  const [pickStaff] = useState(staffNames.length > 0 && !staff); // 이름 없이 들어온 경우에만 고르는 줄을 보인다

  const waterOk = canEditWater(recipe);
  const changes = quickChanges(orig, draft);
  const changed = changes.length > 0;
  const dirty = isNew || changed; // 새 레시피는 시작값 그대로도 저장할 수 있다
  const needStaff = staffNames.length > 0 && !staff;
  // 판교 대체 레시피인데 판교 분쇄도가 확정되지 않았으면(재측정 필요 등) 분쇄도 없는 판교 레시피가 생기므로 막는다
  const blocked = isFallback && baseMesh == null;

  const current = useMemo(
    () => feedback.filter((f) => f.recipeVersion === recipe.updatedAt).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [feedback, recipe.updatedAt]
  );

  const save = async () => {
    if (!dirty || saving || blocked || needStaff) return;
    setSaving(true);
    try {
      onSaved(await saveRecipeDraft({ store, beanKey, bean, brewType, recipe, draft, orig, staff }));
    } catch (e) {
      return toast((e as Error).message, 'error');
    } finally {
      setSaving(false);
    }
    toast(`${bean} ${brewType.toUpperCase()} 레시피를 ${isNew ? '만들었어요' : '수정했어요'}.`);
  };

  const row = (k: QuickField) => {
    const f = QUICK_FIELDS[k];
    const show = (v: number | null) => (v != null ? f.show(v) : '—');
    const was = draft[k] !== orig[k] ? `${isNew ? '기준' : '이전'} ${show(orig[k])}` : '';
    return (
      <StepField
        key={k}
        label={k === 'mesh' ? '분쇄도' : f.label}
        sub={was || (k === 'mesh' ? 'EK43' : '')}
        text={show(draft[k])}
        big={k === 'mesh'} // « » 는 0.5
        onStep={(dir, big) => setDraft((d) => bump(d, orig, k, dir, big ? 5 : 1))}
      />
    );
  };

  return (
    <div className="rounded-sheet bg-background text-foreground shadow-float" style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0, overflow: 'hidden' }}>
      <header style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 12, padding: '20px 16px 16px 24px' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 className="text-body font-medium" style={{ margin: 0, lineHeight: 1.35, wordBreak: 'keep-all', overflowWrap: 'anywhere' }}>
            {label}
          </h2>
          <p className="text-caption text-muted-foreground" style={{ margin: '2px 0 0' }}>
            {STORES.find((s) => s.id === store)?.short}
            {staff && ` · ${honorific(staff)}`}
          </p>
        </div>
        <div className="ta-seg" style={{ flexShrink: 0, flexWrap: 'nowrap' }}>
          {BREW_TYPES.map((t) => (
            <button key={t} type="button" aria-pressed={t === brewType} onClick={() => onBtChange(t)} className={`ta-seg-item justify-center ${t === brewType ? 'ta-seg-on' : ''}`} style={{ width: 60, padding: 0, ...(t === brewType ? brewOnStyle(t) : {}) }}>
              {t.toUpperCase()}
            </button>
          ))}
        </div>
        <CloseButton onClick={onClose} label="레시피 수정 닫기" />
      </header>

      {blocked ? (
        <p className="text-body text-muted-foreground" style={{ margin: 0, padding: '0 24px 24px', wordBreak: 'keep-all' }}>
          판교 분쇄도가 아직 확정되지 않아 여기서는 수정할 수 없어요. 필터커피 탭에서 판교 레시피를 먼저 저장해 주세요.
        </p>
      ) : (
        <>
          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '0 24px 16px', display: 'flex', flexDirection: 'column', gap: 16 }}>
            {(isNew || isFallback) && (
              <p className="text-caption text-muted-foreground" style={{ margin: 0, wordBreak: 'keep-all' }}>
                {isNew ? `${brewType.toUpperCase()} 레시피가 아직 없어요. 기준값을 맞게 고친 뒤 저장해 주세요.` : '판교 레시피 없음 · 양재천 레시피 기준(분쇄도는 판교 환산)'}
              </p>
            )}
            {/* 공용 태블릿이라 이름을 레시피 이력에 남긴다 — 라인업에서 이름을 고르고 들어오면 이 줄은 없다 */}
            {pickStaff && (
              <div style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <span className="text-caption text-muted-foreground">{isNew ? '레시피 잡는 사람' : '수정하는 사람'}</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', columnGap: 16, rowGap: 6 }}>
                  {staffNames.map((n) => (
                    <TextToggle key={n} on={staff === n} onClick={() => onPickStaff(staff === n ? '' : n)}>
                      {honorific(n)}
                    </TextToggle>
                  ))}
                </div>
              </div>
            )}

            <section className="ta-panel" style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
              {FIELDS.filter((k) => (k === 'mesh' ? draft.mesh != null : k === 'waterG' ? waterOk : true)).map(row)}
              {!waterOk && <span className="text-caption text-muted-foreground">이 레시피는 푸어링 구성이 달라 추출량은 필터커피 탭에서 바꿔 주세요.</span>}
            </section>

            {waterOk && !!draft.pourCount && (
              <section className="ta-panel" style={{ flexShrink: 0, paddingTop: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                  <h3 className="text-body font-medium" style={{ margin: 0 }}>
                    푸어링
                  </h3>
                  <button
                    type="button"
                    disabled={!draft.starts && draft.timeSec == null}
                    onClick={() => setDraft((d) => ({ ...d, starts: d.starts ? null : defaultStarts(d.pourCount ?? 1, d.timeSec) }))}
                    className={draft.starts ? 'text-caption text-muted-foreground hover:text-foreground' : 'text-body text-muted-foreground underline hover:text-foreground'}
                    style={{ background: 'none', border: 'none', height: 40, padding: 0, cursor: 'pointer', fontFamily: 'inherit', textUnderlineOffset: 4 }}
                  >
                    {draft.starts ? '시각 지우기' : draft.timeSec == null ? '추출 시간을 먼저 정해 주세요' : '푸어 시각 정하기'}
                  </button>
                </div>
                <PourCountField bare value={draft.pourCount} onPick={(n) => setDraft((d) => setPourCount(d, n))} />
                <div style={{ marginTop: 4 }}>
                  <PourRows waters={(poursOf(recipe, draft) ?? []).map((p) => p.water)} starts={draft.starts} total={draft.timeSec} onChange={(starts) => setDraft((d) => ({ ...d, starts }))} />
                </div>
                {draft.starts && draft.pourCount > 1 && (
                  <p className="text-caption text-muted-foreground" style={{ margin: '8px 0 0' }}>
                    앞 차수를 옮기면 뒤 차수도 같은 만큼 따라 옮겨져요
                  </p>
                )}
              </section>
            )}

            {!isNew && (
              <RecipeOpinions current={current} olderCount={feedback.length - current.length} orig={orig} draft={draft} waterOk={waterOk} onApply={(patch) => setDraft((d) => ({ ...d, ...patch }))} />
            )}
          </div>

          {/* 저장 — 바뀐 내용을 먼저 보여준다 */}
          <footer className="border-t border-border" style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 10, padding: '12px 24px 20px' }}>
            <span className="tabular text-caption text-muted-foreground">
              {changed ? changes.join(' · ') : isNew ? '기준값 그대로 저장할 수 있어요' : '바꾼 값이 없어요'}
              {changed && isFallback && ' — 저장하면 판교 레시피가 새로 생겨요'}
            </span>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" className="ta-btn" style={{ height: 44 }} disabled={!changed || saving} onClick={() => setDraft(() => orig)}>
                되돌리기
              </button>
              <button type="button" className="ta-btn-primary" style={{ height: 44, flex: 1 }} disabled={!dirty || saving || needStaff} onClick={save}>
                {saving ? '저장 중…' : dirty && needStaff ? '이름을 골라 주세요' : '레시피 저장'}
              </button>
            </div>
          </footer>
        </>
      )}
    </div>
  );
}
