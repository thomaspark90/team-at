'use client';

import { useState } from 'react';
import type { BrewFeedback } from '@/lib/types';
import { honorific } from '@/lib/staff/names';
import { chipLabel, meshDeltaText } from '@/lib/garden/brew-feedback';
import { fmtDate } from '@/lib/garden/format';
import { feedbackActions, isApplied, type QuickDraft } from '@/lib/garden/recipe-quick-edit';
import Chevron from '@/components/garden/checklist/Chevron';

// 레시피 수정 창 맨 아래 「의견 N」 — 접힌 한 줄, 누르면 최근 의견과 '적용' 버튼이 펼쳐진다(2026-12-17 대표 결정 시안 1).
// 이 레시피 버전의 의견만 보인다. 적용은 위 조절값에 반영할 뿐이고 저장은 따로.
const RECENT_MAX = 5;

export default function RecipeOpinions({
  current,
  olderCount,
  orig,
  draft,
  waterOk,
  onApply,
}: {
  current: BrewFeedback[]; // 이 버전 의견, 최신순
  olderCount: number; // 이전 버전 의견 수
  orig: QuickDraft;
  draft: QuickDraft;
  waterOk: boolean;
  onApply: (patch: Partial<QuickDraft>) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <section className="ta-panel" style={{ paddingTop: 4, flexShrink: 0 }}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="text-body font-medium"
        style={{ width: '100%', height: 44, display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit' }}
      >
        <span className="tabular">의견 {current.length}</span>
        <Chevron open={open} />
      </button>
      {open && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, padding: '8px 0 4px' }}>
          {current.length === 0 && <span className="text-body text-muted-foreground">이 레시피로 남긴 의견이 아직 없어요.</span>}
          {current.slice(0, RECENT_MAX).map((f) => {
            const delta = meshDeltaText(f.baseMesh, f.nextMesh);
            const acts = feedbackActions(f, orig, waterOk);
            return (
              <div key={f.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <p className="tabular text-caption text-muted-foreground" style={{ margin: 0 }}>
                  {honorific(f.staffName)} · {fmtDate(f.createdAt)}
                  {delta && ` · 분쇄도 ${delta}`}
                </p>
                {f.issues.length > 0 && (
                  <p className="text-body" style={{ margin: 0 }}>
                    {f.issues.map(chipLabel).join(' · ')}
                  </p>
                )}
                {f.memo && (
                  <p className="text-body text-muted-foreground" style={{ margin: 0 }}>
                    {f.memo}
                  </p>
                )}
                {acts.length > 0 && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                    {acts.map((a) => {
                      const on = isApplied(draft, a.patch);
                      return (
                        <button key={a.key} type="button" onClick={() => onApply(a.patch)} aria-pressed={on} className={`ta-btn tabular ${on ? 'bg-muted/50 text-muted-foreground ring-transparent' : ''}`}>
                          {on ? `${a.label.replace(' 적용', '')} 적용됨 ✓` : a.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
          {olderCount > 0 && <span className="tabular text-caption text-muted-foreground">이전 버전 의견 {olderCount}건</span>}
        </div>
      )}
    </section>
  );
}
