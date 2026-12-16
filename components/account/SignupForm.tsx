'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Field, PinField } from '@/components/account/fields';
import PillTabs from '@/components/garden/checklist/PillTabs';
import CloseLink from '@/components/nav/CloseLink';
import Dock from '@/components/ui/Dock';
import { confirmProblem, emailProblem, nameProblem, pinProblem, signupReady } from '@/lib/account/signup-form';
import { STORES, type StoreId } from '@/lib/types';

// 가입 신청 한 장(2026-12-16 시안 A + 지점 고르기) — 지점 · 이름(성 포함) · 본인이 정한 6자리 · 연락 이메일(선택, 승인 알림용).
// 고른 지점은 승인 화면에 미리 골라져 있고, 대표나 운영진이 본인 확인 뒤 승인해야 로그인이 열린다.
const STORE_ITEMS = STORES.map((s) => ({ id: s.id, label: s.short }));

export default function SignupForm() {
  const [store, setStore] = useState<StoreId | null>(null);
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [email, setEmail] = useState('');
  const [left, setLeft] = useState<{ name?: boolean; email?: boolean }>({}); // 칸을 벗어난 뒤에만 틀렸다고 알린다
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await fetch('/api/simple-signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, pin, store, email: email.trim() }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || '신청하지 못했습니다.');
      setDone(body.name);
      window.scrollTo(0, 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : '신청하지 못했습니다.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <header className="mb-10 flex items-center justify-between">
        <h1 className="m-0 text-display">가입 신청</h1>
        <CloseLink href="/" label="로그인 화면으로" />
      </header>
      {done ? (
        <>
          <div role="status" className="ta-surface">
            <div className="flex items-center justify-between gap-3">
              <span className="text-title">{done}</span>
              <span className="ta-tone-warn text-body">승인 대기</span>
            </div>
            <p className="m-0 mt-2 text-body text-muted-foreground">{STORES.find((s) => s.id === store)?.short}</p>
            <p className="m-0 mt-5 text-body">{email.trim() ? `승인되면 ${email.trim()}로 알려드려요.` : '승인되면 로그인할 수 있어요.'}</p>
          </div>
          <Dock><Link href="/" className="ta-fab">로그인 화면으로</Link></Dock>
        </>
      ) : (
        <form id="signup-form" onSubmit={submit} className="space-y-7">
          <div>
            <span className="mb-1 block text-caption text-muted-foreground">주로 근무하는 지점</span>
            <PillTabs ariaLabel="주로 근무하는 지점" items={STORE_ITEMS} value={store as StoreId} onSelect={setStore} />
          </div>
          <Field label="이름 (성 포함)" autoComplete="username" maxLength={12} value={name} onValue={setName} onBlur={() => setLeft((c) => ({ ...c, name: !!name }))} error={left.name ? nameProblem(name) : null} />
          <PinField label="비밀번호 (숫자 6자리)" autoComplete="new-password" value={pin} onValue={setPin} error={pinProblem(pin)} />
          <PinField label="비밀번호 확인" autoComplete="new-password" value={confirm} onValue={setConfirm} error={confirmProblem(pin, confirm)} />
          <Field label="이메일 (선택 · 승인되면 알려드려요)" type="email" inputMode="email" autoComplete="email" maxLength={120} value={email} onValue={setEmail} onBlur={() => setLeft((c) => ({ ...c, email: true }))} error={left.email ? emailProblem(email) : null} />
          {error && <p role="alert" className="ta-error m-0 text-body">{error}</p>}
          <Dock>
            <button type="submit" form="signup-form" className="ta-fab" disabled={busy || !signupReady({ name, store, pin, confirm, email })}>
              {busy ? '신청 중…' : '신청'}
            </button>
          </Dock>
        </form>
      )}
    </>
  );
}
