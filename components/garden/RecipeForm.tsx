'use client';

import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import type { BrewType, PourStep, StoreId } from '@/lib/types';
import { QUICK_FIELDS, fmtTime, parseTime, type QuickField } from '@/lib/garden/recipe-quick-edit';
import { pourCountOf, pourName, withPourCount, withTotalWater } from '@/lib/garden/pour-count';
import { startsOf, withStarts } from '@/lib/garden/pour-time';
import PourSection from '@/components/garden/PourSection';
import RecipeCardHead from '@/components/garden/RecipeCardHead';
import StepField, { stepValue } from '@/components/garden/StepField';
import TastingNoteEditor from '@/components/garden/TastingNoteEditor';

// 필터커피 탭의 레시피 설정 창 — 추출 화면의 수정 창(RecipeQuickEdit)과 같은 카드 한 장(2026-12-17 대표 지시).
// 기본값 → 푸어링 → 테이스팅 노트 → 메모를 아래로 스크롤하며 고치고, 저장은 아래에 고정. 여기서만 차수별 물량 · 노트 · 메모를 고칠 수 있다.
// 그리기와 값 조절만 한다. 불러오기 · 기본값 · 저장은 GardenDashboard 가 맡는다.

/** 레시피 편집 폼 상태 (숫자 값은 문자열, '' = 미설정) */
export interface RecipeFormDraft {
  beanKey: string;
  bean: string;
  brewType: BrewType;
  store: StoreId; // 레시피 지점 — 판교 레시피의 분쇄도는 판교 EK43 다이얼
  presetId: string;
  doseG: string;
  tempC: string;
  grindMesh: string; // '' = 미설정, 그 외 '6.5' 형태
  totalTime: string;
  pours: PourStep[];
  bypassG: number; // 가수(g) — 0 = 없음. 추출량·비율에 포함하지 않는다
  notes: string; // 사용자가 직접 쓴 메모만 — 추천 안내문은 notesHint(placeholder)로만 노출
  notesHint: string;
  tasting: string; // 테이스팅 노트 (원두 공통 — 저장 시 garden-beans로 별도 업서트)
}

export default function RecipeForm({
  draft,
  saving,
  pangyoMesh,
  onChange,
  onBtChange,
  onReset,
  onSave,
  onClose,
}: {
  draft: RecipeFormDraft;
  saving: boolean;
  pangyoMesh: string | null; // 양재천 분쇄도의 판교 환산값(또는 '재측정 필요')
  onChange: (f: (d: RecipeFormDraft) => RecipeFormDraft) => void;
  onBtChange: (bt: BrewType) => void;
  onReset: () => void;
  onSave: () => void;
  onClose: () => void;
}) {
  // 창이 떠 있는 동안 뒤 목록이 따라 스크롤되지 않게
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const set = (patch: Partial<RecipeFormDraft>) => onChange((d) => ({ ...d, ...patch }));
  const total = parseTime(draft.totalTime);
  const starts = startsOf(draft.pours);
  const water = draft.pours.reduce((a, s) => a + s.water, 0);
  const dose = Number(draft.doseG) || null;

  // − / + 한 줄 — 범위·단위는 추출 화면의 수정 창과 같은 QUICK_FIELDS. 바꿀 수 없는 쪽 버튼은 꺼진다
  const row = (k: QuickField, cur: number | null, put: (n: number) => void) => {
    // 분쇄도가 비어 있으면 타입별 매장 기준값에서 시작
    const f = k === 'mesh' ? { ...QUICK_FIELDS.mesh, fallback: draft.brewType === 'ice' ? 6.5 : 7 } : QUICK_FIELDS[k];
    const to = (dir: 1 | -1, big = false) => stepValue(cur, dir * (big ? 0.5 : f.step), f);
    return (
      <StepField
        key={k}
        label={k === 'mesh' ? '분쇄도' : f.label}
        sub={k === 'mesh' ? 'EK43' : undefined}
        text={cur != null ? f.show(cur) : '—'}
        big={k === 'mesh'} // « » 는 0.5
        minusOff={to(-1) === cur}
        plusOff={to(1) === cur}
        onStep={(dir, big) => {
          const n = to(dir, big);
          if (n != null && n !== cur) put(n);
        }}
      />
    );
  };

  const summary = [
    water > 0 && dose && `비율 1 : ${(water / dose).toFixed(1).replace(/\.0$/, '')}`,
    water > 0 && draft.bypassG > 0 && `음료량 ${water + draft.bypassG}g`,
    draft.store === 'yangjae' && draft.grindMesh && pangyoMesh && `판교 분쇄도 ${pangyoMesh === '재측정 필요' ? pangyoMesh : `≈ ${pangyoMesh}`}`,
  ].filter(Boolean);

  // 바깥(어두운 곳)을 눌러도 닫지 않는다 — 쓰던 메모 · 노트가 사라지지 않게. 닫기는 ×
  return createPortal(
    <div style={{ position: 'fixed', inset: 0, zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12, background: 'rgb(0 0 0 / 0.5)' }}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="레시피 설정"
        className="rounded-sheet bg-background text-foreground shadow-float"
        style={{ width: 'min(404px, 100%)', height: 'min(720px, 100%)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
      >
        <RecipeCardHead label={draft.bean} store={draft.store} brewType={draft.brewType} onBtChange={onBtChange} onClose={onClose} />

        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain', padding: '0 24px 20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className="ta-panel" style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
            {row('doseG', dose, (n) => set({ doseG: String(n) }))}
            {/* 총량을 바꾸면 뜸을 뺀 나머지를 지금 횟수대로 5g 단위로 다시 나눈다 */}
            {row('waterG', water || null, (n) => onChange((d) => ({ ...d, pours: withTotalWater(d.pours, n) })))}
            {row('tempC', Number(draft.tempC) || null, (n) => set({ tempC: String(n) }))}
            {row('mesh', Number(draft.grindMesh) || null, (n) => set({ grindMesh: n.toFixed(1) }))}
            {row('timeSec', total, (n) => {
              // 추출 시간은 마지막 푸어 시작보다 짧아질 수 없다
              const last = starts?.slice(-1)[0];
              if (last == null || n > last || n > (total ?? 0)) set({ totalTime: fmtTime(n) });
            })}
            {row('bypassG', draft.bypassG, (n) => set({ bypassG: n }))}
          </section>

          <PourSection
            count={pourCountOf(draft.pours)}
            waters={draft.pours.map((p) => p.water)}
            names={draft.pours.map((p, i) => (!starts && p.at ? `${p.at} ${pourName(p, i)}` : pourName(p, i)))}
            starts={starts}
            total={total}
            onCount={(n) => onChange((d) => (pourCountOf(d.pours) === n ? d : { ...d, pours: withPourCount(d.pours, n, parseTime(d.totalTime)) }))}
            onStarts={(s) => onChange((d) => ({ ...d, pours: withStarts(d.pours, s) }))}
            onWater={(i, w) => onChange((d) => ({ ...d, pours: d.pours.map((s, j) => (j === i ? { ...s, water: w } : s)) }))}
          />

          <section className="ta-panel" style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h3 className="text-body font-medium" style={{ margin: 0 }}>
              테이스팅 노트 <span className="text-caption font-normal text-muted-foreground">HOT · ICE 공통</span>
            </h3>
            <TastingNoteEditor value={draft.tasting} onChange={(v) => set({ tasting: v })} />
          </section>

          <section className="ta-panel" style={{ flexShrink: 0 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span className="text-body font-medium">메모</span>
              <textarea
                value={draft.notes}
                onChange={(e) => set({ notes: e.target.value })}
                placeholder={draft.notesHint || '메모를 남기면 카드에 표시돼요'}
                className="ta-input w-full"
                style={{ height: 'auto', minHeight: 96, paddingTop: 8, paddingBottom: 8, resize: 'vertical' }}
              />
            </label>
          </section>
        </div>

        <footer className="border-t border-border" style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 10, padding: '12px 24px 20px' }}>
          {summary.length > 0 && <span className="tabular text-caption text-muted-foreground">{summary.join(' · ')}</span>}
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" className="ta-btn" style={{ height: 44 }} disabled={saving} onClick={onReset} title={`${draft.brewType.toUpperCase()} 기본값(최근 레시피 20개에서 가장 많이 쓴 값)으로 되돌리기`}>
              기본값으로
            </button>
            <button type="button" className="ta-btn-primary" style={{ height: 44, flex: 1 }} disabled={saving} onClick={onSave}>
              {saving ? '저장 중…' : `${draft.brewType.toUpperCase()} 레시피 저장`}
            </button>
          </div>
        </footer>
      </div>
    </div>,
    document.body
  );
}
