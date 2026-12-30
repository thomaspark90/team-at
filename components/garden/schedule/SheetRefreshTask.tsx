'use client';

import { useCallback, useEffect, useState } from 'react';
import { kstToday } from '@/lib/teaching/kst';
import { RefreshIcon } from './TaskIcons';

// 홈 「업무」의 「스프레드시트 새로고침」 줄(2026-12-30 대표 지시) — 근무표 시트를 고친 뒤 누르면 바로 앱 스케줄에 반영된다.
// 확정 담당 · 운영진 · 대표에게만 보인다(판정은 /api/garden-schedule/sheet-refresh). 누르지 않아도 매일 06:00 에 한 번 반영된다.

interface Status {
  canRefresh: boolean;
  ranAt: string | null;
  ok: boolean;
}

// 「오늘 06:00」 · 「12/28 06:00」
const fmtRan = (iso: string) => {
  const d = new Date(iso);
  const day = d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
  const time = d.toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false });
  return `${day === kstToday() ? '오늘' : `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}`} ${time}`;
};

export default function SheetRefreshTask({ onChanged }: { onChanged?: () => void }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<string[] | null>(null); // 방금 누른 결과 — 지점별 한 줄
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch('/api/garden-schedule/sheet-refresh', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: Status | null) => setStatus(j && j.canRefresh ? j : null))
      .catch(() => setStatus(null));
  }, []);
  useEffect(load, [load]);

  const refresh = async () => {
    setBusy(true);
    setError(null);
    setLines(null);
    const r = await fetch('/api/garden-schedule/sheet-refresh', { method: 'POST' }).catch(() => null);
    const j = (await r?.json().catch(() => null)) as { ok?: boolean; ranAt?: string; lines?: string[]; error?: string } | null;
    setBusy(false);
    if (!r?.ok || !j || !Array.isArray(j.lines)) return setError(j?.error ?? '새로고침하지 못했습니다. 잠시 뒤 다시 눌러 주세요.');
    setLines(j.lines);
    setStatus({ canRefresh: true, ranAt: j.ranAt ?? new Date().toISOString(), ok: j.ok !== false });
    onChanged?.();
  };

  if (!status) return null;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px 14px', padding: '16px 0', flexWrap: 'wrap' }}>
      <span className="min-w-0" style={{ flex: '1 1 220px' }}>
        <span className="text-body text-foreground" style={{ display: 'block' }}>
          근무표 스프레드시트
        </span>
        <span className="text-caption text-muted-foreground" style={{ display: 'block', marginTop: 2 }}>
          {busy ? (
            '시트를 읽어 스케줄에 반영하는 중…'
          ) : (
            <span className={status.ok ? undefined : 'ta-tone-warn'}>
              {status.ranAt ? `마지막 반영 ${status.ok ? '' : '실패 '}${fmtRan(status.ranAt)}` : '아직 반영한 적이 없어요'}
              {!lines && <span className="hidden sm:inline"> · 시트를 고친 뒤 누르면 바로 반영돼요</span>}
            </span>
          )}
        </span>
        {lines?.map((l) => (
          <span key={l} className="text-caption text-muted-foreground" style={{ display: 'block', marginTop: 2 }}>
            {l}
          </span>
        ))}
        {error && (
          <span role="alert" className="text-caption ta-tone-bad" style={{ display: 'block', marginTop: 2 }}>
            {error}
          </span>
        )}
      </span>
      <button type="button" className="ta-btn-soft" disabled={busy} onClick={refresh}>
        <RefreshIcon spinning={busy} />
        {/* 휴대폰은 짧은 문구(2026-12-30 대표 선택 · 휴대폰 시안 B) */}
        <span className="hidden sm:inline">{busy ? '새로고침 중…' : '스프레드시트 새로고침'}</span>
        <span className="sm:hidden">{busy ? '반영 중…' : '새로고침'}</span>
      </button>
    </div>
  );
}
