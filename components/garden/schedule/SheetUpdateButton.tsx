'use client';

import { useState } from 'react';
import type { SheetStatus } from '@/lib/schedule/sheet-sync/status';
import { RefreshIcon } from './TaskIcons';

// 근무표 상태 줄의 「업데이트 261230 06:00」(2026-12-30 대표 선택 · 표기 시안 C) — 마지막으로 시트를 읽어 반영한 시각.
// 운영진에게는 버튼: 누르면 그 자리에서 시트를 다시 읽어 반영한다(홈의 「스프레드시트 새로고침」과 같은 동작 — /api/garden-schedule/sheet-refresh).
// 직원에게는 글자만. 반영에 실패한 상태면 노란색 「업데이트 실패」.

// 「261230 06:00」 — 연월일 6자리 + 시:분(KST)
export const fmtUpdated = (iso: string) => {
  const d = new Date(iso);
  const day = d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }); // 2026-12-30
  return `${day.slice(2).replace(/-/g, '')} ${d.toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false })}`;
};

export default function SheetUpdateButton({ sheet, canRefresh, onUpdated }: { sheet: SheetStatus; canRefresh: boolean; onUpdated: () => void }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false); // 방금 누른 것이 실패
  const bad = failed || !sheet.ok;
  const label = busy ? (
    '업데이트 중…'
  ) : !sheet.ranAt ? (
    '업데이트 전'
  ) : (
    <>
      업데이트 {bad ? '실패 ' : ''}
      <span className="tabular">{fmtUpdated(sheet.ranAt)}</span>
    </>
  );
  if (!canRefresh) return <span className={bad ? 'ta-tone-warn' : undefined}>{label}</span>;

  const refresh = async () => {
    setBusy(true);
    setFailed(false);
    const r = await fetch('/api/garden-schedule/sheet-refresh', { method: 'POST' }).catch(() => null);
    const j = (await r?.json().catch(() => null)) as { ok?: boolean } | null;
    setBusy(false);
    if (!r?.ok || j?.ok === false) setFailed(true);
    onUpdated(); // 근무표와 시각을 다시 불러온다
  };
  return (
    <button
      type="button"
      title="시트를 다시 읽어 반영"
      disabled={busy}
      onClick={refresh}
      className={`inline-flex h-7 items-center gap-1.5 rounded-[8px] pl-2 pr-2.5 text-caption text-foreground transition-colors disabled:opacity-60 [@media(pointer:coarse)]:h-9 ${bad ? 'bg-tone-warn hover:bg-tone-warn/80' : 'bg-muted/70 hover:bg-muted'}`}
    >
      <RefreshIcon spinning={busy} />
      {label}
    </button>
  );
}
