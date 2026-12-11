'use client';

import { useRef, useState } from 'react';
import type { ChecklistShift } from '@/lib/checklist/types';
import { useRowDrag } from './useRowDrag';
import Chevron from './Chevron';

// 조 관리(2026-12-11 시안 B) — 오픈 · 미들 · 마감 같은 조를 직접 만든다. 탭 편집과 같은 방식:
// 이름을 누르면 그 자리에서 고치고, ≡ 로 끌어서 순서를 바꾸고, × 를 두 번 눌러 지우고, 맨 아래 「+ 추가」.
// 업무가 남아 있는 조는 서버가 지우지 못하게 막는다.

export default function ShiftManager({
  shifts,
  onAdd,
  onRename,
  onReorder,
  onRemove,
}: {
  shifts: ChecklistShift[];
  onAdd: (name: string) => Promise<boolean>;
  onRename: (key: string, name: string) => Promise<boolean>;
  onReorder: (keys: string[]) => Promise<boolean>;
  onRemove: (key: string) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null); // 조 key, 새로 만들 땐 'new:'
  const [name, setName] = useState('');
  const [confirming, setConfirming] = useState<string | null>(null);
  const busy = useRef(false);

  const begin = (key: string, value = '') => {
    setEditing(key);
    setName(value);
  };
  const finish = async () => {
    if (busy.current || editing == null) return;
    const v = name.trim();
    const before = shifts.find((s) => s.key === editing)?.name ?? '';
    if (!v || v === before) return setEditing(null);
    busy.current = true;
    if (await (editing === 'new:' ? onAdd(v) : onRename(editing, v))) setEditing(null);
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
      maxLength={12}
      autoFocus
    />
  );

  const { dragId, over, handleProps } = useRowDrag((from, drop) => {
    const keys = shifts.map((s) => s.key);
    const [moved] = keys.splice(from, 1);
    const target = shifts[drop.targetId]?.key;
    const at = keys.indexOf(target);
    if (at < 0) return;
    keys.splice(at + (drop.place === 'after' ? 1 : 0), 0, moved);
    void onReorder(keys);
  }, 'shiftIndex');

  return (
    <section className={open ? 'pb-4' : undefined}>
      <button type="button" className="flex w-full items-center justify-between gap-3 py-3.5 text-left" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span className="min-w-0">
          <span className="block text-caption text-muted-foreground">조</span>
          <span className="mt-0.5 block text-body">{shifts.map((s) => s.name).join(' · ')}</span>
        </span>
        <Chevron open={open} className="text-muted-foreground" />
      </button>
      {open && (
        <>
          <p className="mt-2 text-caption text-muted-foreground">조마다 체크리스트가 한 장씩 생깁니다. 업무가 하나도 없는 조는 체크 화면에 나오지 않습니다.</p>
          <ul className="mt-1">
            {shifts.map((s, i) => (
              <li key={s.key} data-shift-index={i} className={`relative flex min-h-11 items-center gap-2 ${dragId === i ? 'opacity-40' : ''}`}>
                {over?.targetId === i && dragId !== null && dragId !== i && <span aria-hidden className={`absolute inset-x-0 h-0.5 bg-foreground ${over.place === 'before' ? 'top-0' : 'bottom-0'}`} />}
                <button
                  type="button"
                  aria-label={`${s.name} 끌어서 옮기기`}
                  title="끌어서 옮기기"
                  className="flex h-10 w-8 shrink-0 cursor-grab touch-none select-none items-center justify-center text-title text-muted-foreground active:cursor-grabbing"
                  {...handleProps(i)}
                >
                  ≡
                </button>
                {editing === s.key ? (
                  field('조 이름')
                ) : (
                  <button type="button" className="min-h-11 min-w-0 flex-1 cursor-text truncate text-left text-body" title="눌러서 이름 고치기" onClick={() => begin(s.key, s.name)}>
                    {s.name}
                  </button>
                )}
                <button
                  type="button"
                  aria-label={`${s.name} 조 삭제`}
                  title="삭제 — 업무가 없는 조만 지울 수 있습니다"
                  className={`flex h-10 min-w-10 shrink-0 items-center justify-center hover:text-foreground disabled:opacity-30 ${confirming === s.key ? 'text-body text-amber-600' : 'text-muted-foreground'}`}
                  disabled={shifts.length <= 1}
                  onBlur={() => setConfirming(null)}
                  onClick={() => (confirming === s.key ? (setConfirming(null), void onRemove(s.key)) : setConfirming(s.key))}
                >
                  {confirming === s.key ? (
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
          <div className="flex min-h-11 items-center pl-10 pr-12">
            {editing === 'new:' ? (
              field('새 조 이름', '새 조 이름')
            ) : (
              <button type="button" className="min-h-11 text-body text-muted-foreground hover:text-foreground" onClick={() => begin('new:')}>
                + 추가
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
