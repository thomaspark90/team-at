'use client';

import { useCallback, useEffect, useState } from 'react';
import { fmtDuration, staffDeadline } from '@/lib/schedule/adjust';
import type { ChangeSum, CheckStatus, DayChange } from '@/lib/schedule/month-check';
import { monthRange } from '@/lib/schedule/monthly';
import { fmtMd, kstToday } from '@/lib/teaching/kst';
import { STORES } from '@/lib/types';

// 근무표 위 「N월 내 근무 변동」(2026-12-29 대표 지시) — 운영진이 확인 요청을 보낸 근무자 본인에게만 보인다.
// 맞아요 / 다른 점이 있어요(무엇이 다른지 적으면 운영진에게 알림). 답한 뒤 내역이 바뀌면 다시 묻는다.
type Check = { month: string; status: CheckStatus; note: string; digest: string; sum: ChangeSum; changes: (DayChange & { reasons: string[] })[]; pending: number };
const signed = (min: number) => (min === 0 ? '시각만 바뀜' : `${min > 0 ? '+' : '−'}${fmtDuration(Math.abs(min))}`);

export default function MyMonthCheck() {
  const [check, setCheck] = useState<Check | null>(null);
  const [open, setOpen] = useState(false); // 답한 뒤에는 접어 둔다
  const [writing, setWriting] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(
    () =>
      fetch('/api/garden-schedule/month-check', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : { check: null }))
        .then((j: { check: Check | null }) => setCheck(j.check))
        .catch(() => setCheck(null)),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);
  if (!check || check.status === 'none') return null;

  const answer = async (a: 'ok' | 'differs') => {
    setBusy(true);
    setError(null);
    const r = await fetch('/api/garden-schedule/month-check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ month: check.month, answer: a, digest: check.digest, note }) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    setBusy(false);
    if (!r?.ok) {
      setError(j?.error ?? '보내지 못했습니다. 다시 눌러 주세요.');
      if (j?.stale) load();
      return;
    }
    setWriting(false);
    setOpen(false);
    setNote('');
    load();
  };
  const label = `${Number(check.month.slice(5))}월`;
  const answered = check.status === 'ok' || check.status === 'differs';
  const lastDay = monthRange(check.month)[1];
  const canRecord = kstToday() <= staffDeadline(lastDay);
  const multi = new Set(check.changes.map((c) => c.store)).size > 1;

  return (
    <section className="ta-panel mb-8 print:hidden">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="text-title">{label} 내 근무 변동</span>
        {answered && (
          <>
            <span className={`text-caption ${check.status === 'ok' ? 'ta-tone-ok' : 'ta-tone-warn'}`}>{check.status === 'ok' ? '맞다고 확인했어요' : '운영진에게 알렸어요'}</span>
            <button type="button" className="ta-btn ml-auto" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? '닫기' : '보기'}</button>
          </>
        )}
      </div>
      {(!answered || open) && (
        <div className="mt-2">
          <p className="m-0 text-caption text-muted-foreground">
            {check.status === 'changed' ? <span className="ta-tone-warn">답한 뒤에 내역이 바뀌었어요. 다시 확인해 주세요.</span> : '급여에 반영하기 전에 맞는지 확인해 주세요.'}
          </p>
          <dl className="m-0 mt-4 space-y-1 text-body">
            {[['추가근무', check.changes.filter((c) => c.delta > 0).length, check.sum.added] as const, ['줄어든 근무', check.changes.filter((c) => c.delta < 0).length, check.sum.reduced] as const].map(([name, n, min]) => (
              <div key={name} className="flex justify-between gap-4">
                <dt>{name}</dt>
                <dd className="m-0 font-medium tabular">{n ? `${n}건 · ${fmtDuration(min)}` : '없음'}</dd>
              </div>
            ))}
          </dl>
          {check.changes.length > 0 ? (
            <ul className="m-0 mt-4 list-none p-0">
              {check.changes.map((c) => (
                <li key={`${c.date}|${c.store}`} className="border-t border-border py-3">
                  <div className="flex flex-wrap justify-between gap-x-3 text-body">
                    <span className="tabular">{fmtMd(c.date)} · {signed(c.delta)}</span>
                    <span className="tabular text-muted-foreground">{c.from} → {c.to}</span>
                  </div>
                  {(multi || c.reasons.length > 0) && <p className="m-0 mt-1 text-caption text-muted-foreground">{[multi ? STORES.find((s) => s.id === c.store)?.short : '', ...c.reasons].filter(Boolean).join(' · ')}</p>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="m-0 mt-4 text-body text-muted-foreground">계획대로 근무한 것으로 기록돼 있어요.</p>
          )}
          {check.pending > 0 && <p className="m-0 mt-3 text-caption ta-tone-warn">운영진 확인을 기다리는 추가근무 {check.pending}건은 아직 들어 있지 않아요.</p>}
          {canRecord && <p className="m-0 mt-3 text-caption text-muted-foreground">빠진 추가근무는 오른쪽 아래 「추가근무」에서 직접 남길 수 있어요. {fmtMd(lastDay)} 근무는 {fmtMd(staffDeadline(lastDay))} 밤 12시까지예요.</p>}
          {check.status === 'differs' && check.note && <p className="m-0 mt-3 text-caption text-muted-foreground">내가 남긴 말 — {check.note}</p>}
          {writing ? (
            <div className="mt-5 space-y-3">
              <textarea aria-label="다른 점" className="ta-input min-h-24 w-full" placeholder="어느 날이 어떻게 다른지 적어주세요. 예: 12/17 1시간 더 일했어요" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
              <div className="flex items-center gap-3">
                <button type="button" className="ta-btn-primary" disabled={busy || !note.trim()} onClick={() => answer('differs')}>운영진에게 보내기</button>
                <button type="button" className="fc-txt text-body" onClick={() => setWriting(false)}>취소</button>
              </div>
            </div>
          ) : (
            check.status !== 'ok' && (
              <div className="mt-5 flex flex-wrap gap-3">
                <button type="button" className="ta-btn" disabled={busy} onClick={() => setWriting(true)}>다른 점이 있어요</button>
                <button type="button" className="ta-btn-primary" disabled={busy} onClick={() => answer('ok')}>맞아요</button>
              </div>
            )
          )}
          {error && <p role="alert" className="m-0 mt-3 text-body ta-tone-bad">{error}</p>}
        </div>
      )}
    </section>
  );
}
