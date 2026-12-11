'use client';

import { useCallback, useEffect, useState } from 'react';
import type { ChecklistSuggestion, SuggestionStatus } from '@/lib/checklist/types';
import type { StoreId } from '@/lib/types';
import Chevron from './Chevron';
import { CELL, CELL_BODY, CELL_LABEL, type CellProps } from './settingCell';

// 제안함(2026-12-11) — 근무자가 항목에 남긴 제안. 관리 담당·운영진이 [반영]·[보류]로 처리한다.
// 반영은 기록용 표시일 뿐 항목을 자동으로 바꾸지 않는다 — 실제 수정은 아래 항목 목록에서 한다.

const when = (iso: string) =>
  new Date(iso).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
const STATUS_LABEL: Record<SuggestionStatus, string> = { open: '대기', accepted: '반영', dismissed: '보류' };

export default function SuggestionInbox({
  store,
  onCounts,
  open,
  dim,
  onToggle,
}: CellProps & {
  store: StoreId;
  onCounts: (openByItem: Map<number, number>) => void; // 항목 목록에 '제안 n' 표시용
}) {
  const [list, setList] = useState<ChecklistSuggestion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showHandled, setShowHandled] = useState(false);

  const publish = useCallback(
    (next: ChecklistSuggestion[]) => {
      setList(next);
      const counts = new Map<number, number>();
      next.filter((s) => s.status === 'open').forEach((s) => counts.set(s.itemId, (counts.get(s.itemId) ?? 0) + 1));
      onCounts(counts);
    },
    [onCounts],
  );

  useEffect(() => {
    setList(null);
    fetch(`/api/garden-checklist/suggestions?store=${store}`, { cache: 'no-store' })
      .then(async (r) => {
        const j = await r.json().catch(() => null);
        if (!r.ok || !j) throw new Error(j?.error ?? '의견을 불러오지 못했습니다.');
        setError(null);
        publish(j.suggestions ?? []);
      })
      .catch((e: Error) => setError(e.message));
  }, [store, publish]);

  const decide = async (id: number, status: SuggestionStatus) => {
    const r = await fetch('/api/garden-checklist/suggestions', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok) return setError(j?.error ?? '저장하지 못했습니다.');
    setError(null);
    publish((list ?? []).map((s) => (s.id === id ? j.suggestion : s)));
  };

  const waiting = (list ?? []).filter((s) => s.status === 'open');
  const handled = (list ?? []).filter((s) => s.status !== 'open');

  const row = (s: ChecklistSuggestion) => (
    <li key={s.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 py-2">
      <div className="min-w-[12rem] flex-1">
        <p className="text-caption text-muted-foreground">
          {s.shiftName} · {s.itemLabel}
        </p>
        <p className="text-body">{s.body}</p>
        <p className="text-caption text-muted-foreground">
          {s.byName} · {when(s.createdAt)}
          {s.status !== 'open' && ` · ${STATUS_LABEL[s.status]}: ${s.handledByName ?? ''}`}
        </p>
      </div>
      <div className="flex gap-5 text-body">
        {s.status === 'open' ? (
          <>
            <button type="button" className="min-h-10 hover:opacity-70" onClick={() => decide(s.id, 'accepted')}>반영</button>
            <button type="button" className="min-h-10 text-muted-foreground hover:text-foreground" onClick={() => decide(s.id, 'dismissed')}>보류</button>
          </>
        ) : (
          <button type="button" className="min-h-10 text-muted-foreground hover:text-foreground" onClick={() => decide(s.id, 'open')}>되돌리기</button>
        )}
      </div>
    </li>
  );

  return (
    <section className="contents">
      <button type="button" className={CELL(dim)} aria-expanded={open} onClick={onToggle}>
        <span className="min-w-0">
          <span className={CELL_LABEL(open)}>의견</span>
          <span className="mt-0.5 block text-body">{list === null ? '' : waiting.length > 0 ? <span className="text-amber-600">새 의견 {waiting.length}</span> : '없음'}</span>
        </span>
      </button>
      {error && <p className="ta-error order-last col-span-2 mt-2 text-body">{error}</p>}
      {open && list !== null && (
        <div className={CELL_BODY}>
          {waiting.length === 0 && <p className="mt-2 text-body text-muted-foreground">처리할 의견이 없습니다.</p>}
          <ul className="mt-2 divide-y divide-border">{waiting.map(row)}</ul>
          {handled.length > 0 && (
            <div className="mt-2">
              <button type="button" className="min-h-9 text-caption text-muted-foreground" onClick={() => setShowHandled((v) => !v)}>
                처리한 의견 {handled.length} <Chevron open={showHandled} />
              </button>
              {showHandled && <ul className="divide-y divide-border opacity-70">{handled.map(row)}</ul>}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
