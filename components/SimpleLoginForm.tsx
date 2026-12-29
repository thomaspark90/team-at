'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Field, PinField } from '@/components/account/fields';
import GoogleLoginLink from '@/components/LoginButton';
import Dock from '@/components/ui/Dock';

// 로그인 — 이름 + 숫자 6자리(스탭 · 매니저)가 주 행동이고, 구글 팀 계정은 글자 버튼이다(2026-12-16 시안 A).
// 로그인 API 가 세션 쿠키를 심으면 그대로 이동한다(첫 로그인은 비밀번호 변경 화면으로). 가입 신청은 /signup.
export default function SimpleLoginForm() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await fetch('/api/simple-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, pin }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || '로그인하지 못했습니다.');
      router.replace(body.next || '/garden/teaching');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : '로그인하지 못했습니다.');
      setBusy(false);
    }
  };

  return (
    <form id="login-form" onSubmit={submit} className="w-full space-y-7">
      <Field label="이름" autoComplete="username" maxLength={12} value={name} onValue={setName} />
      <PinField label="비밀번호" placeholder="숫자 6자리" autoComplete="current-password" value={pin} onValue={setPin} />
      {error && <p role="alert" className="ta-error m-0 text-body">{error}</p>}
      <div className="flex items-center justify-between">
        <Link href="/signup" className="inline-flex h-10 items-center text-body text-foreground">가입 신청 ›</Link>
        <GoogleLoginLink />
      </div>
      <Dock>
        <button type="submit" form="login-form" className="ta-fab" disabled={busy || !name.trim() || pin.length !== 6}>
          {busy ? '확인 중…' : '로그인'}
        </button>
      </Dock>
    </form>
  );
}
