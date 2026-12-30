'use client';

import { useEffect, useState } from 'react';
import { diffLine } from '@/lib/schedule/sheet-sync/diff';
import type { StoreId } from '@/lib/types';
import { RefreshIcon } from './TaskIcons';

// 공유하기 창의 「시트 반영 전」 경고(2026-12-30 대표 지시 · 1안) — 시트는 고쳤는데 아직 앱에 반영되지 않은 근무표를 공유하는 사고를 막는다.
// 창이 열리면(기간을 바꾸면) 그 지점 시트를 읽어 앱과 견준다(3~5초). 다르면 경고와 「시트 반영하기」가 뜨고, 같으면 아무것도 뜨지 않는다.
// 시트를 고치는 중인지는 알 수 없다 — 이 순간 시트와 다른지만 알려 준다.

export type SheetCheck = 'checking' | 'same' | 'differs' | 'unknown'; // unknown = 확인하지 못함(공유는 막지 않는다)

export default function SheetDiffNotice({ store, from, to, onState, onSynced }: { store: StoreId; from: string; to: string; onState: (s: SheetCheck) => void; onSynced: () => void }) {
  const [line, setLine] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [round, setRound] = useState(0); // 반영한 뒤 다시 확인

  useEffect(() => {
    let on = true;
    setLine(null);
    setFailed(false);
    onState('checking');
    fetch(`/api/garden-schedule/sheet-refresh?store=${store}&from=${from}&to=${to}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { connected?: boolean; ok?: boolean; cells?: number; leaves?: number } | null) => {
        if (!on) return;
        if (!j || j.connected === undefined) return onState('same'); // 확인 권한이 없는 계정 — 예전처럼 둔다
        if (!j.connected) return onState('same');
        if (!j.ok) {
          setFailed(true);
          return onState('unknown');
        }
        const l = diffLine({ cells: j.cells ?? 0, leaves: j.leaves ?? 0 });
        setLine(l);
        onState(l ? 'differs' : 'same');
      })
      .catch(() => {
        if (!on) return;
        setFailed(true);
        onState('unknown');
      });
    return () => {
      on = false;
    };
    // onState 는 부모의 setState — 바뀌지 않는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, from, to, round]);

  const sync = async () => {
    setBusy(true);
    setError(null);
    const r = await fetch('/api/garden-schedule/sheet-refresh', { method: 'POST' }).catch(() => null);
    const j = (await r?.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    setBusy(false);
    if (!r?.ok || j?.ok === false) return setError(j?.error ?? '반영하지 못했습니다. 잠시 뒤 다시 눌러 주세요.');
    onSynced(); // 그림을 다시 그린다
    setRound((n) => n + 1);
  };

  if (failed) return <p className="m-0 mt-3 text-caption ta-tone-warn">시트와 같은지 확인하지 못했습니다. 시트를 방금 고쳤다면 홈의 「스프레드시트 새로고침」을 먼저 눌러 주세요.</p>;
  if (!line) return null;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md bg-tone-warn/60 px-3 py-2">
      <span className="min-w-0 flex-1 basis-[200px] text-caption text-foreground">
        {line}
        {error && <span role="alert" className="block">{error}</span>}
      </span>
      <button type="button" className="ta-btn-soft bg-background/70 hover:bg-background" disabled={busy} onClick={sync}>
        <RefreshIcon spinning={busy} />
        {busy ? '반영 중…' : '시트 반영하기'}
      </button>
    </div>
  );
}
