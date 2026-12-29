'use client';

import { useEffect, useRef, useState } from 'react';
import TastingNoteEditor from '@/components/garden/TastingNoteEditor';

// 필터커피 장부 펼침의 「노트」 칸(2026-12-14) — 테이스팅 노트를 원두 줄에서 바로 넣는다.
// 예전엔 「레시피」 카드 안 옅은 글자(+ 테이스팅 노트)뿐이라 찾기 어려웠고, 레시피가 없는 원두는 넣을 길이 없었다.
// 저장 버튼 없이 칩을 더하거나 지울 때마다 바로 저장한다(실패하면 화면 값을 되돌린다).
// 값 · 저장 형식은 기존과 같은 쉼표 문자열 — 레시피 보드 · 원두카드가 그대로 읽는다.
export default function LedgerTasting({
  value,
  onSave,
  autoFocus = false,
}: {
  value: string; // 지금 보이는 노트(레시피에서 쓴 노트 → 없으면 발주 때 노트)
  onSave: (next: string) => Promise<boolean>;
  autoFocus?: boolean; // 줄의 「노트 입력 필요」로 들어왔을 때 입력 칸에 바로 커서
}) {
  const [draft, setDraft] = useState(value);
  const [saving, setSaving] = useState(false);
  const seq = useRef(0); // 연달아 고칠 때 마지막 저장의 결과만 화면에 반영

  // 바깥 값이 바뀌면(다른 화면에서 저장 · 재조회) 따라간다 — 저장 중에는 방금 입력한 값을 지킨다
  useEffect(() => {
    if (!saving) setDraft(value);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 저장이 끝난 직후엔 아래 change 가 값을 정한다
  }, [value]);

  const change = async (next: string) => {
    const mine = ++seq.current;
    setDraft(next);
    setSaving(true);
    const ok = await onSave(next);
    if (mine !== seq.current) return;
    if (!ok) setDraft(value);
    setSaving(false);
  };

  return (
    <div style={{ maxWidth: 520 }}>
      <TastingNoteEditor value={draft} onChange={change} autoFocus={autoFocus} />
      {saving && (
        <span className="text-caption text-muted-foreground" style={{ display: 'block', marginTop: 8 }}>
          저장 중…
        </span>
      )}
    </div>
  );
}
