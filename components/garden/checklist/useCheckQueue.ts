'use client';

import { useRef, useState } from 'react';
import { cardKey, CheckQueue, type CheckJob, type SaveResult } from '@/lib/checklist/check-queue';
import type { ChecklistCard, ChecklistCheck } from '@/lib/checklist/types';

// 체크 저장 — 누르면 바로 보이고 여기서 뒤따라 저장한다(lib/checklist/check-queue). 보드가 들고 있어 조나 날짜를 넘겨도 저장이 이어진다.
// 연결이 끊기면 한 번 더 보내 보고, 그래도 안 되면 그 업무만 되돌리고 그 줄에 알린다.

const TIMEOUT = 12_000;
const OFFLINE = '저장되지 않았습니다. 연결을 확인하고 다시 눌러 주세요.';

async function post(job: CheckJob): Promise<SaveResult | null> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT);
  try {
    const r = await fetch('/api/garden-checklist/check', {
      method: 'POST',
      keepalive: true, // 누르자마자 다른 화면으로 가도 저장을 마친다
      signal: abort.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...job.card, itemId: job.itemId, action: job.check ? 'done' : 'clear', staffId: job.staffId }),
    });
    const j = await r.json().catch(() => null);
    if (r.ok && j) return { ok: true, check: j.check };
    return { ok: false, error: j?.error ?? OFFLINE };
  } catch {
    return null; // 연결이 끊겼거나 너무 오래 걸림
  } finally {
    clearTimeout(timer);
  }
}

const send = async (job: CheckJob): Promise<SaveResult> => (await post(job)) ?? (await post(job)) ?? { ok: false, error: OFFLINE };

export function useCheckQueue(onSaved: (card: CheckJob['card'], itemId: number, check: ChecklistCheck | null) => void, onFailed: () => void) {
  const [pending, setPending] = useState<CheckJob[]>([]);
  const [failed, setFailed] = useState<Record<string, { error: string; done: boolean }>>({}); // 장|업무 → 문구, 하려던 것(체크 · 취소)
  const on = useRef({ onSaved, onFailed });
  on.current = { onSaved, onFailed };
  const queue = useRef<CheckQueue | null>(null);
  queue.current ??= new CheckQueue(send, {
    change: setPending,
    saved: (job, check) => on.current.onSaved(job.card, job.itemId, check),
    failed: (job, error) => {
      setFailed((cur) => ({ ...cur, [`${cardKey(job.card)}|${job.itemId}`]: { error, done: !!job.check } }));
      on.current.onFailed(); // 응답만 못 받고 실제로는 저장됐을 수 있다 — 서버의 모습을 다시 가져온다
    },
  });
  return {
    pending,
    /** 이 장에서 저장하지 못한 업무의 문구. 다시 가져와 보니 하려던 대로 돼 있으면 숨긴다 */
    failedOf: (card: ChecklistCard, itemId: number): string | undefined => {
      const f = failed[`${cardKey(card)}|${itemId}`];
      return f && f.done !== card.checks.some((c) => c.itemId === itemId && c.status === 'done') ? f.error : undefined;
    },
    save: (job: CheckJob) => {
      setFailed((cur) => {
        const next = { ...cur };
        delete next[`${cardKey(job.card)}|${job.itemId}`];
        return next;
      });
      queue.current!.push(job);
    },
    flush: (card: ChecklistCard) => queue.current!.flush(card),
  };
}
