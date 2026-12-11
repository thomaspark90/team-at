'use client';

import { useState } from 'react';

// 항목 제안 입력(2026-12-11) — 항목 옆 [제안]을 누르면 열린다. 보내면 그 지점 관리 담당·운영진에게 알림이 가고
// 항목 관리 화면의 제안함에 쌓인다. 체크 상태와는 무관하다.

export default function SuggestBox({ onSend, onClose }: { onSend: (body: string) => Promise<string | null>; onClose: () => void }) {
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    if (!body.trim()) return setError('의견을 적어 주세요.');
    setBusy(true);
    const err = await onSend(body.trim());
    setBusy(false);
    if (err) setError(err);
  };

  return (
    <div className="mb-2 mt-1 space-y-2">
      <textarea
        className="min-h-20 w-full resize-none border-b border-border bg-transparent py-2 text-body outline-none placeholder:text-muted-foreground/60 focus:border-foreground"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="이 업무에 대한 의견 (예: 순서를 바꾸면 좋겠어요, 설명이 더 필요해요, 매일 말고 주 1회면 충분해요)"
        maxLength={500}
        autoFocus
      />
      {error && <p className="ta-error text-caption">{error}</p>}
      <div className="flex justify-end gap-6 text-body">
        <button type="button" className="min-h-11 text-muted-foreground hover:text-foreground" onClick={onClose} disabled={busy}>
          취소
        </button>
        <button type="button" className="min-h-11 disabled:opacity-40" onClick={send} disabled={busy}>
          {busy ? '보내는 중' : '의견 보내기'}
        </button>
      </div>
    </div>
  );
}
