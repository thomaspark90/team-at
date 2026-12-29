'use client';

import { useCallback, useEffect, useState } from 'react';
import { STORES, type StoreId } from '@/lib/types';
import type { RosterMatch } from '@/lib/staff/names';
import { approvalStore, approvalStores, storeMismatch } from '@/lib/account/signup-form';
import { invalidatePending } from '@/lib/schedule/pending-client';
import IdentityCheck from '@/components/account/IdentityCheck';
import CheckRow from '@/components/ui/CheckRow';
import PillTabs from '@/components/garden/checklist/PillTabs';

// 가입 신청 — 직원 명부 맨 위 요약 면(2026-12-16 시안 A). 신청자가 고른 주로 근무하는 지점이 미리 골라져 있고, 두 지점에서 일하면 함께 고른다. 본인 확인을 체크해야 승인된다.
// 대기가 없으면 아무것도 보이지 않는다.
type Signup = { userId: string; name: string; requestedAt: string; match: RosterMatch; homeStore: StoreId | null; rosterStores: StoreId[]; requestedStore: StoreId | null };

const api = '/api/garden-schedule/staff/signups';
const STORE_ITEMS = STORES.map((s) => ({ id: s.id, label: s.short }));
const short = (id: StoreId | null) => STORES.find((s) => s.id === id)?.short ?? '';

const MATCH_LABEL: Record<RosterMatch, { text: string; cls: string }> = {
  active: { text: '명부와 일치', cls: 'ta-tone-ok' },
  left: { text: '퇴사자와 같은 이름 · 승인하면 재직', cls: 'ta-tone-warn' },
  none: { text: '명부에 없음 · 승인하면 추가', cls: 'ta-tone-warn' },
};

export default function SignupRequests({ onChanged }: { onChanged: () => void }) {
  const [signups, setSignups] = useState<Signup[]>([]);
  const [stores, setStores] = useState<Record<string, StoreId>>({});
  const [both, setBoth] = useState<Record<string, boolean>>({}); // 다른 지점에서도 근무하는가 — 고르기 전에는 명부대로
  const [confirmed, setConfirmed] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await fetch(api, { cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (r.ok) setSignups(j.signups ?? []);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const send = async (method: 'POST' | 'DELETE', body: unknown) => {
    setBusy(true);
    setError(null);
    const r = await fetch(api, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) setError(j.error ?? '처리하지 못했습니다.');
    await load();
    invalidatePending();
    onChanged();
    setBusy(false);
  };

  if (!signups.length) return null;

  return (
    <section aria-label="가입 신청" className="ta-surface max-w-[560px]">
      <h2 className="m-0 text-caption font-normal text-muted-foreground">가입 신청 <span className="tabular">{signups.length}</span></h2>
      {error && <p role="alert" className="ta-error m-0 mt-2 text-body">{error}</p>}
      <ul className="m-0 mt-2 list-none space-y-10 p-0">
        {signups.map((s) => {
          const store = approvalStore(s, stores[s.userId]);
          const other = STORES.find((x) => x.id !== store);
          const worksBoth = both[s.userId] ?? s.rosterStores.length > 1;
          const label = MATCH_LABEL[s.match];
          const ok = !!confirmed[s.userId];
          return (
            <li key={s.userId}>
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <span className="text-title">{s.name}</span>
                <span className={`text-caption ${label.cls}`}>{label.text}</span>
              </div>
              <div className="mt-4">
                <span className="mb-1 block text-caption text-muted-foreground">주로 근무하는 지점</span>
                <PillTabs ariaLabel={`${s.name} 주로 근무하는 지점`} items={STORE_ITEMS} value={store as StoreId} onSelect={(id) => setStores((cur) => ({ ...cur, [s.userId]: id }))} />
                {storeMismatch(s) && <span className="ta-tone-warn mt-2 inline-block text-caption">신청은 {short(s.requestedStore)} · 명부는 {short(s.homeStore)}</span>}
              </div>
              {store && other && (
                <div className="mt-2">
                  <CheckRow label={`${other.short}에서도 근무해요`} ariaLabel={`${s.name}님은 ${other.short}에서도 근무해요`} checked={worksBoth} disabled={busy} onChange={(v) => setBoth((cur) => ({ ...cur, [s.userId]: v }))} />
                </div>
              )}
              <div>
                <IdentityCheck name={s.name} checked={ok} disabled={busy} onChange={(v) => setConfirmed((cur) => ({ ...cur, [s.userId]: v }))} />
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  className="ta-btn"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm(`${s.name}님의 가입 신청을 거절할까요? 신청이 삭제됩니다.`)) send('DELETE', { userId: s.userId });
                  }}
                >
                  거절
                </button>
                <button type="button" className="ta-btn" disabled={busy || !store || !ok} onClick={() => store && send('POST', { userId: s.userId, stores: approvalStores(store, worksBoth), identityConfirmed: true })}>승인</button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
