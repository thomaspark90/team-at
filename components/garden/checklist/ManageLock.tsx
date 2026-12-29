'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

// 공용 태블릿의 체크리스트 설정 잠금(2026-12-17) — 매니저 · 운영진의 휴대폰 뒷자리 4자리를 넣으면 10분 동안 열린다.
// 공용 기기: 잠겨 있으면 번호 칸만, 열려 있으면 children 과 「잠그기」. 쓰는 동안은 늘리고, 10분 동안 손대지 않으면 다시 잠근다.
// 개인 계정(매니저 · 운영진): children 위에 자기 번호를 등록하는 줄. 그 밖의 계정은 children 만.
const API = '/api/garden-checklist/manage-lock';
type Status = { device: true; store: string; locked: boolean; until: number | null; minutes: number; anyPin: boolean } | { device: false; canRegister: boolean; pinSet: boolean };
const post = async (body: Record<string, unknown>) => {
  const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
  const j = await r?.json().catch(() => null);
  return { ok: !!r?.ok && !!j, j: j as (Status & { error?: string }) | null };
};
const PIN = 'h-12 w-40 border-b border-border bg-transparent text-center text-title tracking-[0.5em] outline-none placeholder:tracking-normal placeholder:text-muted-foreground/60 focus:border-foreground';

function PinField({ label, busy, onDone }: { label: string; busy: boolean; onDone: (pin: string) => void }) {
  const [pin, setPin] = useState('');
  useEffect(() => {
    if (!busy) setPin('');
  }, [busy]);
  // 키보드가 떠서 화면이 낮아지면 칸이 밀려 나간다 — 다시 보이는 자리로
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const show = () => document.activeElement === ref.current && ref.current?.scrollIntoView({ block: 'center' });
    window.addEventListener('resize', show);
    return () => window.removeEventListener('resize', show);
  }, []);
  return (
    <input
      ref={ref}
      aria-label={label}
      className={PIN}
      type="password"
      inputMode="numeric"
      autoComplete="off"
      maxLength={4}
      placeholder="4자리"
      value={pin}
      disabled={busy}
      autoFocus
      onChange={(e) => {
        const v = e.target.value.replace(/\D/g, '').slice(0, 4);
        setPin(v);
        if (v.length === 4) onDone(v);
      }}
    />
  );
}

export default function ManageLock({ children }: { children: ReactNode }) {
  const [st, setSt] = useState<Status | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const touched = useRef(0);

  const load = useCallback(async () => {
    const r = await fetch(API, { cache: 'no-store' }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (r?.ok && j) setSt(j);
    else setError(j?.error ?? '불러오지 못했습니다.');
  }, []);
  useEffect(() => void load(), [load]);

  const send = async (body: Record<string, unknown>) => {
    setBusy(true);
    const { ok, j } = await post(body);
    setBusy(false);
    setError(ok ? null : (j?.error ?? '연결을 확인해 주세요.'));
    if (ok && j) setSt(j);
    return ok;
  };

  // 열려 있는 동안 — 손을 대면 1분에 한 번 늘리고, 끝나는 시각이 되면 잠근다
  const open = st?.device && !st.locked ? st.until : null;
  useEffect(() => {
    if (!open) return;
    const lock = setTimeout(() => setSt((s) => (s?.device ? { ...s, locked: true, until: null } : s)), Math.max(0, open - Date.now()));
    const touch = () => {
      if (Date.now() - touched.current < 60_000) return;
      touched.current = Date.now();
      void post({ action: 'extend' }).then(({ ok, j }) => {
        const next = j as { locked?: boolean; until?: number } | null;
        if (next && (ok || next.locked)) setSt((s) => (s?.device ? { ...s, locked: !ok, until: ok ? (next.until ?? null) : null } : s));
      });
    };
    touched.current = Date.now();
    window.addEventListener('pointerdown', touch);
    window.addEventListener('keydown', touch);
    return () => {
      clearTimeout(lock);
      window.removeEventListener('pointerdown', touch);
      window.removeEventListener('keydown', touch);
    };
  }, [open]);

  if (!st) return error ? <p className="ta-error text-body">{error}</p> : null;

  if (st.device && st.locked)
    return (
      <section className="mx-auto flex max-w-sm flex-col items-center pt-6 text-center short:pt-0">
        <h2 className="m-0 text-title">매니저 확인</h2>
        <p className="m-0 mt-2 text-body text-muted-foreground short:mt-1">
          {st.anyPin ? '공용 태블릿에서는 매니저나 운영진의 휴대폰 뒷자리 4자리를 넣어야 설정을 바꿀 수 있습니다.' : '아직 번호를 등록한 매니저가 없습니다. 매니저가 자기 휴대폰에서 체크리스트 설정에 들어가 4자리를 등록해 주세요.'}
        </p>
        {st.anyPin && (
          <div className="mt-6 short:mt-3">
            <PinField label="휴대폰 뒷자리 4자리" busy={busy} onDone={(pin) => void send({ action: 'unlock', pin })} />
          </div>
        )}
        {error && (
          <p role="alert" className="mt-4 w-fit text-body ta-tone-bad short:mt-2">
            {error}
          </p>
        )}
      </section>
    );

  return (
    <>
      {st.device ? (
        <p className="mb-6 flex items-center justify-between gap-3 text-caption text-muted-foreground">
          설정이 열려 있습니다. {st.minutes}분 동안 쓰지 않으면 다시 잠깁니다.
          <button type="button" className="ta-btn h-10 shrink-0" disabled={busy} onClick={() => void send({ action: 'lock' })}>
            잠그기
          </button>
        </p>
      ) : (
        st.canRegister && (
          <section className="mb-8">
            <h2 className="m-0 text-body">공용 태블릿 수정 번호</h2>
            <p className="m-0 mt-0.5 text-caption text-muted-foreground">매장 공용 태블릿에서 설정을 바꿀 때 넣는 번호입니다. 휴대폰 뒷자리 4자리를 등록해 주세요.</p>
            <div className="mt-2 flex min-h-12 items-center justify-between gap-3">
              {editing ? (
                <PinField
                  label="등록할 4자리"
                  busy={busy}
                  onDone={async (pin) => {
                    if (!(await send({ action: 'setPin', pin }))) return;
                    setEditing(false);
                    setSaved(true);
                  }}
                />
              ) : (
                <span className="text-body">{st.pinSet ? (saved ? '등록했습니다' : '등록됨') : <span className="ta-tone-warn">아직 등록하지 않았습니다</span>}</span>
              )}
              <button type="button" className="ta-btn h-10 shrink-0" disabled={busy} onClick={() => (setError(null), setEditing((v) => !v))}>
                {editing ? '취소' : st.pinSet ? '변경' : '등록'}
              </button>
            </div>
            {error && (
              <p role="alert" className="mt-2 w-fit text-caption ta-tone-bad">
                {error}
              </p>
            )}
          </section>
        )
      )}
      {children}
    </>
  );
}
