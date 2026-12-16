'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PinField } from '@/components/account/fields';
import CloseLink from '@/components/nav/CloseLink';
import Dock from '@/components/ui/Dock';
import { confirmProblem, pinProblem } from '@/lib/account/signup-form';

// 간편 계정 비밀번호 변경 — 현재 6자리 + 새 6자리(확인). 첫 로그인이면 '받은 비밀번호'로 묻고 닫기를 숨긴다.
export default function PinChangeForm() {
  const router = useRouter();
  const [state, setState] = useState<{ simpleLogin: boolean; displayName: string | null; pinResetRequired: boolean } | null>(null);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/account/pin', { cache: 'no-store' })
      .then((r) => r.json())
      .then(setState)
      .catch(() => setState({ simpleLogin: false, displayName: null, pinResetRequired: false }));
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await fetch('/api/account/pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPin: current, newPin: next }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || '변경하지 못했습니다.');
      router.replace('/garden/teaching');
    } catch (err) {
      setError(err instanceof Error ? err.message : '변경하지 못했습니다.');
    } finally {
      setBusy(false);
    }
  };

  if (!state) return <p className="text-body text-muted-foreground">불러오는 중…</p>;
  if (!state.simpleLogin) {
    return <p className="text-body text-muted-foreground">구글 계정은 여기서 비밀번호를 바꾸지 않습니다.</p>;
  }

  const first = state.pinResetRequired;
  return (
    <div className="max-w-[360px]">
      <header className="mb-10 flex items-center justify-between">
        <h1 className="m-0 text-display">비밀번호 변경</h1>
        {/* 첫 로그인 · 초기화 직후에는 바꾸고 나가야 해서 닫기를 두지 않는다 */}
        {!first && <CloseLink href="/garden/teaching" label="교육으로 돌아가기" />}
      </header>
      <form id="pin-form" onSubmit={submit} className="space-y-7">
        <PinField label={first ? '받은 비밀번호' : '현재 비밀번호'} autoComplete="off" autoFocus value={current} onValue={setCurrent} />
        <PinField label="새 비밀번호 (숫자 6자리)" autoComplete="off" value={next} onValue={setNext} error={pinProblem(next)} />
        <PinField label="새 비밀번호 확인" autoComplete="off" value={confirm} onValue={setConfirm} error={confirmProblem(next, confirm)} />
        {error && <p role="alert" className="ta-error m-0 text-body">{error}</p>}
        {/* 2026-12-12 디자인 시스템 v2(D7): 화면의 주 행동 — 하단 고정 검은 알약 */}
        <Dock>
          <button type="submit" form="pin-form" className="ta-fab" disabled={busy || current.length !== 6 || next.length !== 6 || !!pinProblem(next) || next !== confirm}>
            {busy ? '변경 중…' : '변경'}
          </button>
        </Dock>
      </form>
    </div>
  );
}
