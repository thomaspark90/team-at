'use client';

import { useRef, useState } from 'react';
import type { ChecklistCategory } from '@/lib/checklist/types';
import Chevron from './Chevron';

// 카테고리 관리(2026-12-11) — 체크 화면 헤더 탭의 이름을 추가·변경·삭제한다. 어느 구역이 어느 카테고리인지는 구역 제목 옆에서 고른다.
// 삭제한 카테고리의 구역은 첫 카테고리로 간다.

export default function CategoryManager({
  categories,
  onAdd,
  onRename,
  onRemove,
}: {
  categories: ChecklistCategory[];
  onAdd: (name: string) => Promise<boolean>;
  onRename: (id: number, name: string) => Promise<boolean>;
  onRemove: (id: number) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const [name, setName] = useState('');
  const [confirming, setConfirming] = useState<number | null>(null); // × 를 한 번 누른 카테고리 — 「삭제」 글자로 바뀌고, 한 번 더 눌러야 지워진다

  const begin = (id: number | 'new', value = '') => {
    setEditing(id);
    setName(value);
  };
  // 엔터 · 바깥 누르기 = 저장. 비었거나 그대로면 그냥 닫는다. (엔터 뒤에 blur 가 한 번 더 와도 두 번 저장하지 않게 busy 로 막는다)
  const busy = useRef(false);
  const finish = async () => {
    if (busy.current || editing == null) return;
    const v = name.trim();
    const before = editing === 'new' ? '' : (categories.find((c) => c.id === editing)?.name ?? '');
    if (!v || v === before) return setEditing(null);
    busy.current = true;
    if (await (editing === 'new' ? onAdd(v) : onRename(editing, v))) setEditing(null);
    busy.current = false;
  };
  const field = (label: string, placeholder?: string) => (
    <input
      aria-label={label}
      className="h-9 min-w-0 flex-1 border-b border-foreground bg-transparent text-body outline-none"
      value={name}
      placeholder={placeholder}
      onChange={(e) => setName(e.target.value)}
      onBlur={() => void finish()}
      onKeyDown={(e) => (e.key === 'Enter' ? void finish() : e.key === 'Escape' ? setEditing(null) : undefined)}
      maxLength={20}
      autoFocus
    />
  );

  return (
    <section className={open ? 'pb-4' : undefined}>
      <button type="button" className="flex w-full items-center justify-between gap-3 py-3.5 text-left" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span className="min-w-0">
          <span className="block text-caption text-muted-foreground">파트</span>
          <span className="mt-0.5 block text-body">{categories.map((c) => c.name).join(' · ')}</span>
        </span>
        <Chevron open={open} className="text-muted-foreground" />
      </button>
      {open && (
        <>
          <p className="mt-2 text-caption text-muted-foreground">파트가 둘 이상이면 체크 화면 위쪽에 파트별로 나뉘어 나옵니다. 카테고리마다 어느 파트에 넣을지는 아래 카테고리 이름 밑에서 고릅니다.</p>
          {/* 시안 B(2026-12-11) — 이름을 누르면 그 자리에서 고친다. 오른쪽엔 지우는 × 하나 */}
          <ul className="mt-1">
            {categories.map((c) => (
              <li key={c.id} className="flex min-h-11 items-center gap-2">
                {editing === c.id ? (
                  field('파트 이름')
                ) : (
                  <button type="button" className="min-h-11 min-w-0 flex-1 cursor-text truncate text-left text-body" title="눌러서 이름 고치기" onClick={() => begin(c.id, c.name)}>
                    {c.name}
                  </button>
                )}
                <button
                  type="button"
                  aria-label={`${c.name} 파트 삭제`}
                  title="삭제 — 이 파트의 카테고리는 첫 파트로 갑니다"
                  className={`flex h-10 min-w-10 shrink-0 items-center justify-center hover:text-foreground disabled:opacity-30 ${confirming === c.id ? 'text-body text-amber-600' : 'text-muted-foreground'}`}
                  disabled={categories.length <= 1}
                  onBlur={() => setConfirming(null)}
                  onClick={() => (confirming === c.id ? (setConfirming(null), void onRemove(c.id)) : setConfirming(c.id))}
                >
                  {confirming === c.id ? (
                    '삭제'
                  ) : (
                    <svg aria-hidden width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
                      <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
                    </svg>
                  )}
                </button>
              </li>
            ))}
          </ul>
          <div className="flex min-h-11 items-center pr-12">
            {editing === 'new' ? (
              field('새 파트 이름', '새 파트 이름')
            ) : (
              <button type="button" className="min-h-11 text-body text-muted-foreground hover:text-foreground" onClick={() => begin('new')}>
                + 추가
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
