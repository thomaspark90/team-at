'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

// 구글 팀 계정 로그인 — 주 행동은 이름 로그인이라 여기서는 글자 버튼이다(2026-12-16).
export default function GoogleLoginLink() {
  const [loading, setLoading] = useState(false);

  const signIn = async () => {
    setLoading(true);
    const supabase = createClient();
    // 구글 hd(도메인 제한)는 쓰지 않는다 — 대표 계정이 gmail 이라 함께 막힌다.
    // 비팀 계정 차단은 auth/callback 의 즉시 로그아웃 + middleware 의 팀 도메인 검사로 처리.
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) setLoading(false);
  };

  return (
    <button type="button" onClick={signIn} disabled={loading} className="inline-flex h-10 items-center text-body text-muted-foreground transition-colors hover:text-foreground">
      {loading ? '이동 중…' : 'Google 팀 계정 ›'}
    </button>
  );
}
