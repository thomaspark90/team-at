'use client';

import { useState } from 'react';
import type { ChecklistCategory } from '@/lib/checklist/types';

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

  const begin = (id: number | 'new', value = '') => {
    setEditing(id);
    setName(value);
  };
  const save = async () => {
    const v = name.trim();
    if (!v || editing == null) return;
    if (await (editing === 'new' ? onAdd(v) : onRename(editing, v))) setEditing(null);
  };

  return (
    <section className={open ? 'pb-4' : undefined}>
      <button type="button" className="flex min-h-10 w-full items-baseline justify-between gap-4 text-left" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span className="shrink-0 text-caption text-muted-foreground">카테고리</span>
        <span className="min-w-0 truncate text-body">
          {categories.map((c) => c.name).join(' · ')} <span className="text-muted-foreground">{open ? '접기' : '›'}</span>
        </span>
      </button>
      {open && (
        <>
          <p className="mt-2 text-caption text-muted-foreground">체크 화면 위쪽 탭으로 나옵니다. 구역마다 어느 카테고리인지는 아래 구역 제목 옆에서 고릅니다.</p>
          <ul className="mt-2 divide-y divide-border">
            {categories.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2 py-2">
                {editing === c.id ? (
                  <form className="flex min-w-0 flex-1 gap-2" onSubmit={(e) => (e.preventDefault(), void save())}>
                    <input aria-label="카테고리 이름" className="ta-input min-w-0 flex-1" value={name} onChange={(e) => setName(e.target.value)} maxLength={20} autoFocus />
                    <button type="submit" className="ta-btn">저장</button>
                    <button type="button" className="ta-btn" onClick={() => setEditing(null)}>취소</button>
                  </form>
                ) : (
                  <>
                    <span className="min-w-0 flex-1 text-body">{c.name}</span>
                    <button type="button" className="ta-btn" onClick={() => begin(c.id, c.name)}>이름</button>
                    <button type="button" className="ta-btn" disabled={categories.length <= 1} onClick={() => onRemove(c.id)} title="이 카테고리의 구역은 첫 카테고리로 갑니다">
                      삭제
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
          {editing === 'new' ? (
            <form className="mt-2 flex gap-2" onSubmit={(e) => (e.preventDefault(), void save())}>
              <input aria-label="새 카테고리 이름" className="ta-input min-w-0 flex-1" value={name} onChange={(e) => setName(e.target.value)} placeholder="새 카테고리 이름" maxLength={20} autoFocus />
              <button type="submit" className="ta-btn">추가</button>
              <button type="button" className="ta-btn" onClick={() => setEditing(null)}>취소</button>
            </form>
          ) : (
            <button type="button" className="ta-btn mt-2" onClick={() => begin('new')}>
              + 카테고리
            </button>
          )}
        </>
      )}
    </section>
  );
}
