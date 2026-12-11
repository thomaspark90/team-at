'use client';

import type { ReactNode } from 'react';
import { SHIFT_LABEL, type ShiftType } from '@/lib/checklist/types';
import { progressTone } from './progressTone';

// 글자는 본문 · 캡션 · 진행률 숫자(40px) 세 가지, 굵기는 하나(2026-12-11 글자 정리 시안 4).
// 체크 화면 머리(2026-12-11, 시안 1 「큰 숫자」) — 카드 하나에 진행률을 크게, 남은 항목 · 마감은 작은 라벨과 값으로.
// 그 아래 조마다 한 줄: 채워진 면의 길이와 파스텔 색이 진행률이다. 누르면 그 조의 장으로 바꾼다.

export interface HeroShift {
  shiftType: ShiftType;
  pct: number;
}

export default function ChecklistHero({
  title,
  pct,
  leftLabel,
  left,
  total,
  deadline,
  closed,
  shifts,
  shift,
  onShift,
  actions,
}: {
  title: string;
  pct: number;
  leftLabel: string;
  left: number;
  total: number;
  deadline: string | null;
  closed: boolean;
  shifts: HeroShift[];
  shift: ShiftType;
  onShift: (s: ShiftType) => void;
  actions?: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <section className="rounded-[22px] bg-muted/50 p-5">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-body">{title}</h2>
          <div className="-mr-2 -mt-2 flex items-center">{actions}</div>
        </div>
        <div className="mt-9 flex items-end justify-between gap-4">
          <dl className="flex gap-6">
            <div>
              <dt className="text-caption text-muted-foreground">{leftLabel}</dt>
              <dd className="text-body">
                {left} / {total}
              </dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground">체크 마감</dt>
              <dd className={`text-body ${closed ? 'text-amber-600' : ''}`}>{deadline ?? '자정'}</dd>
            </div>
          </dl>
          <p className="tabular text-[40px] leading-[0.8] tracking-[-0.04em]" aria-label={`진행률 ${pct}%`}>
            {pct}
            <span className="ml-1 text-body tracking-normal">%</span>
          </p>
        </div>
      </section>
      <div role="tablist" aria-label="조" className="space-y-2">
        {shifts.map((s) => {
          const on = s.shiftType === shift;
          return (
            <button
              key={s.shiftType}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => onShift(s.shiftType)}
              className={`relative flex h-[50px] w-full items-center justify-between overflow-hidden rounded-2xl bg-muted/40 px-5 text-body ${on ? 'text-foreground' : 'text-muted-foreground'}`}
            >
              <span aria-hidden className="absolute inset-y-0 left-0 rounded-2xl transition-[width]" style={{ width: `${s.pct}%`, background: progressTone(s.pct) }} />
              <span className="relative">{SHIFT_LABEL[s.shiftType]}</span>
              <span className="tabular relative">{s.pct}%</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
