'use client';

import { useState } from 'react';
import { requestTargets, type CheckStatus } from '@/lib/schedule/month-check';
import { invalidatePending } from '@/lib/schedule/pending-client';

// 근무시간 › 본인 확인 요청(2026-12-29 대표 지시) — 운영진이 직접 눌러 보낸다. 누르면 받을 사람을 먼저 보여 주고, 한 번 더 눌러야 나간다.
export type CheckPerson = { staffId: number; name: string; hasAccount: boolean; check: { status: CheckStatus; note: string } };

export async function sendRequest(month: string, staffIds: number[]): Promise<string | null> {
  const r = await fetch('/api/garden-schedule/month-check', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ month, staffIds }) }).catch(() => null);
  if (r?.ok) {
    invalidatePending();
    return null;
  }
  return (await r?.json().catch(() => null))?.error ?? '보내지 못했습니다.';
}

export default function MonthCheckRequest({ month, people, waiting, onDone }: { month: string; people: CheckPerson[]; waiting: number; onDone: () => void }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const can = people.filter((p) => p.hasAccount);
  const ok = can.filter((p) => p.check.status === 'ok').length;
  const noAccount = people.filter((p) => !p.hasAccount);
  const { first, ids } = requestTargets(people.map((p) => ({ staffId: p.staffId, hasAccount: p.hasAccount, status: p.check.status })));
  const send = async () => {
    setBusy(true);
    setError(null);
    const err = await sendRequest(month, ids);
    setBusy(false);
    if (err) return setError(err);
    setAsking(false);
    onDone();
  };
  return (
    <section className="ta-panel space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="text-body">
          본인 확인 <b className="font-medium tabular">{ok} / {can.length}명</b>
          {noAccount.length > 0 && <span className="ml-2 text-caption text-muted-foreground">앱 계정 없음 {noAccount.length}명 — {noAccount.map((p) => p.name).join(', ')}</span>}
        </span>
        {!asking && ids.length > 0 && <button type="button" className="ta-btn ml-auto" onClick={() => setAsking(true)}>{first ? '확인 요청 보내기' : '아직인 사람에게 다시 보내기'}</button>}
      </div>
      {waiting > 0 && <p className="m-0 text-caption ta-tone-warn">승인을 기다리는 추가근무가 {waiting}건 있습니다. 「근무 정리」에서 먼저 처리하면 다시 묻지 않아도 됩니다.</p>}
      {asking && (
        <div className="space-y-3">
          <p className="m-0 text-body">{people.filter((p) => ids.includes(p.staffId)).map((p) => p.name).join(', ')} — {ids.length}명에게 「{Number(month.slice(5))}월 근무 변동 n건, 맞나요?」 알림을 보냅니다.</p>
          <div className="flex items-center gap-3">
            <button type="button" className="ta-btn-primary" disabled={busy} onClick={send}>보내기</button>
            <button type="button" className="fc-txt text-body" onClick={() => setAsking(false)}>취소</button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="m-0 text-caption ta-tone-bad">{error}</p>}
    </section>
  );
}
