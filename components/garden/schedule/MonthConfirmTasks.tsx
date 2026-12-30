'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { EMPTY_MONTH_CONFIRM, monthLabel, type MonthConfirmData, type MonthConfirmItem } from '@/lib/schedule/month-confirm';
import { STORES } from '@/lib/types';
import { CheckIcon } from './TaskIcons';

// 홈 「업무」의 달 단위 스케줄 확정 줄(2026-12-29 대표 지시) — 규칙은 lib/schedule/month-confirm.
//  확정 담당: 「초안 확정하기」(직원에게 안 보임 · 운영진 검토 대기) · 「확정하기」(직원에게 보임)
//  운영진 · 대표: 초안 확정된 달만 뜬다 — 「검토하기」(한 달 시간 막대) · 「확정하기」

export const reviewHref = (i: { store: string; month: string }) => `/garden/schedule/review?store=${i.store}&month=${i.month}`;

export async function postMonthConfirm(store: string, month: string, action: 'draft' | 'confirm'): Promise<string | null> {
  const r = await fetch('/api/garden-schedule/month-confirm', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ store, month, action }) }).catch(() => null);
  if (r?.ok) return null;
  return (await r?.json().catch(() => null))?.error ?? '저장하지 못했습니다.';
}

/** null = 불러오는 중 */
export function useMonthConfirm(enabled = true) {
  const [data, setData] = useState<MonthConfirmData | null>(enabled ? null : EMPTY_MONTH_CONFIRM);
  const load = useCallback(() => {
    if (!enabled) return;
    fetch('/api/garden-schedule/month-confirm', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : EMPTY_MONTH_CONFIRM))
      .then((j) => setData(Array.isArray(j?.items) ? j : EMPTY_MONTH_CONFIRM))
      .catch(() => setData(EMPTY_MONTH_CONFIRM));
  }, [enabled]);
  useEffect(load, [load]);
  return { data, reload: load };
}

const storeLabel = (id: string) => STORES.find((s) => s.id === id)?.label ?? id;
const fmtDay = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + 9 * 3600_000);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
};

export default function MonthConfirmTasks({ data, onChanged }: { data: MonthConfirmData; onChanged: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [asking, setAsking] = useState<string | null>(null); // 확정은 한 번 더 묻는다 — 직원에게 바로 보인다
  const [error, setError] = useState<string | null>(null);
  const run = async (i: MonthConfirmItem, action: 'draft' | 'confirm') => {
    const key = `${i.store}:${i.month}`;
    setBusy(key);
    setError(null);
    const err = await postMonthConfirm(i.store, i.month, action);
    setBusy(null);
    setAsking(null);
    if (err) return setError(err);
    onChanged();
  };
  if (!data.items.length) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {error && <p role="alert" className="m-0 text-caption ta-tone-bad">{error}</p>}
      {data.items.map((i) => {
        const key = `${i.store}:${i.month}`;
        const empty = i.shiftCount === 0;
        const off = busy === key || empty;
        return (
          <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '8px 14px', padding: '16px 0', flexWrap: 'wrap' }}>
            <span className="min-w-0" style={{ flex: '1 1 220px' }}>
              <span className="text-body text-foreground" style={{ display: 'block' }}>
                {monthLabel(i.month)} {storeLabel(i.store)} 스케줄
              </span>
              <span className="text-caption text-muted-foreground" style={{ display: 'block', marginTop: 2 }}>
                {empty
                  ? '아직 적힌 근무가 없어요. 근무표를 먼저 작성해 주세요.'
                  : i.status === 'draft'
                    ? `초안 확정 · 검토 대기${i.draftedAt ? ` · ${fmtDay(i.draftedAt)}` : ''}${i.draftedBy ? ` ${i.draftedBy}` : ''} · 직원에게는 아직 안 보여요`
                    : `${i.weeks.length}주 · 확정하면 직원에게 보여요`}
              </span>
            </span>
            {asking === key ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 14 }}>
                <span className="text-caption text-muted-foreground">직원에게 바로 보입니다.</span>
                <button type="button" className="ta-btn-soft" disabled={off} onClick={() => run(i, 'confirm')}>
                  <CheckIcon />
                  확정
                </button>
                <button type="button" className="fc-txt text-body" onClick={() => setAsking(null)}>
                  취소
                </button>
              </span>
            ) : (
              <span style={{ display: 'inline-flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px 10px' }}>
                <Link href={reviewHref(i)} className="fc-txt text-body">
                  {i.status === 'draft' ? '검토하기' : '미리 보기'}
                </Link>
                {data.confirmer && i.status === 'open' && (
                  <button type="button" className="ta-btn-soft" disabled={off} onClick={() => run(i, 'draft')}>
                    <CheckIcon />
                    초안 확정하기
                  </button>
                )}
                {data.editor && (
                  <button type="button" className="ta-btn-soft" disabled={off} onClick={() => setAsking(key)}>
                    <CheckIcon />
                    {monthLabel(i.month)} 스케줄 확정하기
                  </button>
                )}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
