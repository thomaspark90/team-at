'use client';

import type { ReactNode } from 'react';
import { progressTone } from './progressTone';

// 체크 화면 머리(2026-12-11) — 카드 하나에: 맨 위 조 선택 알약(전체 · 오픈 · 마감, 고른 것에 가는 테두리) + 기록 · 설정,
// 아래에 작은 라벨 + 값, 오른쪽 아래 진행률 숫자, 맨 밑에 얇은 진행 줄(길이와 파스텔 색이 진행률).
// 글자는 본문 · 캡션 · 진행률 숫자(40px) 세 가지, 굵기는 하나.

export default function ChecklistHero<T extends string>({
  storeLabel,
  pct,
  leftLabel,
  left,
  total,
  deadline,
  closed,
  shifts = [],
  shift,
  onShift,
  actions,
  title,
}: {
  title?: string; // 조를 고르지 않는 화면(주간 · 월간) — 조 알약 자리에 기간을 적는다
  storeLabel?: string | null; // 지점 탭이 없는 화면(지점이 하나)에서만 — 어느 지점인지 라벨로 보여 준다
  pct: number;
  leftLabel: string;
  left: number;
  total: number;
  deadline: string | null;
  closed: boolean;
  shifts?: { id: T; label: string }[];
  shift?: T;
  onShift?: (s: T) => void;
  actions?: ReactNode;
}) {
  return (
    <section className="rounded-surface bg-muted/50 px-5 pb-5 pt-4">
      <div className="flex items-center justify-between gap-3">
        {title ? (
          <h2 className="flex h-9 min-w-0 items-center text-body">{title}</h2>
        ) : (
          <div role="tablist" aria-label="조" className="-ml-1 flex items-center gap-0.5">
            {shifts.map((s) => {
              const on = s.id === shift;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => onShift?.(s.id)}
                  className={`h-9 rounded-full px-4 text-body ${on ? 'text-foreground ring-1 ring-inset ring-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        )}
        <div className="-mr-2 flex shrink-0 items-center">{actions}</div>
      </div>
      <div className="mt-6 flex items-end justify-between gap-4">
        <dl className="flex min-w-0 gap-6">
          {storeLabel && (
            <div>
              <dt className="text-caption text-muted-foreground">지점</dt>
              <dd className="text-body">{storeLabel}</dd>
            </div>
          )}
          <div>
            <dt className="text-caption text-muted-foreground">{leftLabel}</dt>
            <dd className="text-body">
              {left} / {total}
            </dd>
          </div>
          <div>
            <dt className="text-caption text-muted-foreground">기한</dt>
            <dd className={`text-body ${closed ? 'ta-tone-warn' : ''}`}>{deadline ?? '자정'}</dd>
          </div>
        </dl>
        <p className="tabular shrink-0 text-display leading-[0.85]" aria-label={`진행률 ${pct}%`}>
          {pct}
          <span className="ml-1 text-body tracking-normal">%</span>
        </p>
      </div>
      <div aria-hidden className="mt-4 h-1.5 overflow-hidden rounded-full bg-foreground/[0.07]">
        <div className="h-full rounded-full transition-[width]" style={{ width: `${pct}%`, background: progressTone(pct) }} />
      </div>
    </section>
  );
}
