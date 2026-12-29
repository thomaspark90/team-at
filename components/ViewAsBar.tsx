'use client';

import { useEffect, useState } from 'react';

// 직원 화면으로 보기(lib/access/view-as) — 대표에게만 보인다.
// 꺼져 있으면 화면 왼쪽 아래의 테두리 버튼(작은 글자는 못 찾는다 — 2026-12-29), 켜져 있으면 화면 위에 「○○ 님 화면으로 보는 중 · 보기 전용」 띠와 끝내기.
type Person = { id: string; email: string; name: string; staff: boolean };
type State = { canUse: boolean; active?: { id: string; name: string; email: string } | null; people?: Person[] };

export default function ViewAsBar() {
  const [st, setSt] = useState<State | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetch('/api/view-as', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { canUse: false }))
      .then(setSt)
      .catch(() => setSt({ canUse: false }));
  }, []);
  if (!st?.canUse) return null;

  const go = async (method: 'POST' | 'DELETE', userId?: string) => {
    setBusy(true);
    setError(null);
    const r = await fetch('/api/view-as', { method, headers: { 'Content-Type': 'application/json' }, body: userId ? JSON.stringify({ userId }) : undefined }).catch(() => null);
    if (!r?.ok) {
      setBusy(false);
      return setError((await r?.json().catch(() => null))?.error ?? '바꾸지 못했습니다.');
    }
    // 화면 전체가 계정 기준으로 다시 그려져야 한다
    window.location.href = method === 'POST' ? '/garden' : window.location.pathname;
  };

  if (st.active)
    return (
      <div role="status" className="sticky top-0 z-[100] flex items-center justify-center gap-4 bg-tone-warn px-4 py-2 text-caption text-foreground">
        <span>
          <strong className="font-medium">{st.active.name}</strong> 님 화면으로 보는 중 · 보기 전용(저장되지 않습니다)
        </span>
        <button type="button" className="underline underline-offset-2" disabled={busy} onClick={() => go('DELETE')}>
          끝내기
        </button>
      </div>
    );

  return (
    <div className="ta-viewas fixed bottom-5 left-5 z-[100] text-body">
      {open && (
        <div className="mb-2 max-h-[60vh] w-[280px] overflow-y-auto border border-border bg-background p-2" style={{ boxShadow: 'var(--shadow-float)', borderRadius: 10 }}>
          {error && <p className="m-0 px-2 py-1 ta-tone-bad">{error}</p>}
          <ul className="m-0 list-none p-0">
            {(st.people ?? []).map((p) => (
              <li key={p.id}>
                <button type="button" disabled={busy} onClick={() => go('POST', p.id)} className="flex min-h-9 w-full items-center justify-between gap-2 px-2 text-left hover:bg-accent disabled:opacity-40">
                  <span className="truncate">{p.name}</span>
                  <span className="truncate text-muted-foreground">{p.staff ? '' : p.email.split('@')[0]}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <button
        type="button"
        aria-expanded={open}
        className="inline-flex min-h-11 items-center gap-2 border border-foreground bg-background px-4 text-body text-foreground hover:bg-accent"
        style={{ borderRadius: 999 }}
        onClick={() => setOpen((v) => !v)}
      >
        직원 화면으로 보기
        <span aria-hidden>{open ? '×' : '›'}</span>
      </button>
    </div>
  );
}
