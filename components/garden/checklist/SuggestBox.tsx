'use client';

import { useState } from 'react';

// 항목 제안 입력(2026-12-11) — 항목 옆 [제안]을 누르면 열린다. 보내면 그 지점 관리 담당·운영진에게 알림이 가고
// 항목 관리 화면의 제안함에 쌓인다. 체크 상태와는 무관하다.

export default function SuggestBox({ onSend, onClose }: { onSend: (body: string) => Promise<string | null>; onClose: () => void }) {
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    if (!body.trim()) return setError('제안 내용을 적어 주세요.');
    setBusy(true);
    const err = await onSend(body.trim());
    setBusy(false);
    if (err) setError(err);
  };

  return (
    <div className="mb-2 mt-1 space-y-2">
      <textarea
        className="ta-input min-h-20 w-full"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="이 항목에 대한 제안 (예: 순서를 바꾸면 좋겠어요, 설명이 더 필요해요, 매일 말고 주 1회면 충분해요)"
        maxLength={500}
        autoFocus
      />
      {error && <p className="ta-error text-caption">{error}</p>}
      <div className="flex gap-2">
        <button type="button" className="ta-btn" onClick={send} disabled={busy}>
          {busy ? '보내는 중' : '제안 보내기'}
        </button>
        <button type="button" className="ta-btn" onClick={onClose} disabled={busy}>
          취소
        </button>
      </div>
    </div>
  );
}
