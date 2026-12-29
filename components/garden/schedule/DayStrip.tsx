'use client';

import { useEffect, useRef } from 'react';
import { addDays } from '@/lib/teaching/kst';

// 날짜 띠 — 한 화면에 7일(넓은 화면은 14일), 좌우로 밀어 넘긴다(2026-12-29 대표 선택 C안 — 테두리 ‹ › 알약과 「오늘로」를 걷어냄).
// 근무 정리는 오늘이 맨 오른쪽 끝(ahead 0), 근무표 일 보기는 앞날도 본다(ahead — 2026-12-29 대표 선택 PC C안: 윗줄 네 칸 · 요일 띠 두 벌을 이 띠 하나로). 확인할 건이 있는 날에는 점이 찍힌다. 매달 1일에는 요일 대신 「1월」처럼 달을 적는다.
const WD = ['일', '월', '화', '수', '목', '금', '토'];
const BACK = 62; // 지난달 1일까지는 늘 닿는다

export default function DayStrip({ date, today, marked, ahead = 0, onChange }: { date: string; today: string; marked?: Set<string>; ahead?: number; onChange: (date: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const cur = useRef<HTMLButtonElement>(null);
  const first = useRef(true);
  // 고른 날이 가운데 오게(오늘이면 오른쪽 끝에 붙는다). 세로 스크롤은 건드리지 않는다.
  useEffect(() => {
    const b = box.current;
    const c = cur.current;
    if (!b || !c) return;
    b.scrollTo({ left: c.offsetLeft - (b.clientWidth - c.clientWidth) / 2, behavior: first.current ? 'auto' : 'smooth' });
    first.current = false;
  }, [date]);
  // 고른 날이 범위 밖이면(월 보기에서 먼 날을 열었을 때) 그 날까지 늘린다
  const from = date < addDays(today, -BACK) ? addDays(date, -7) : addDays(today, -BACK);
  const to = date > addDays(today, ahead) ? addDays(date, 7) : addDays(today, ahead);
  const list: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) list.push(d);
  return (
    <div ref={box} role="group" aria-label="날짜 고르기" className="relative -mx-2 flex snap-x sm:mx-0 sm:max-w-[700px] overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {list.map((d) => {
        const on = d === date;
        const day = Number(d.slice(8, 10));
        const wd = WD[new Date(`${d}T00:00:00Z`).getUTCDay()];
        const dot = marked?.has(d);
        return (
          <button key={d} ref={on ? cur : undefined} type="button" aria-pressed={on} aria-label={`${Number(d.slice(5, 7))}/${day}(${wd})${d === today ? ' 오늘' : ''}${dot ? ' · 확인 대기' : ''}`} className="flex w-[calc(100%/7)] shrink-0 sm:w-[calc(100%/14)] snap-start flex-col items-center pb-1 pt-1.5" onClick={() => onChange(d)}>
            <span className={`text-caption ${day === 1 || d === today ? 'text-foreground' : 'text-muted-foreground'}`}>{day === 1 ? `${Number(d.slice(5, 7))}월` : d === today ? '오늘' : wd}</span>
            <span className={`tabular mt-1 flex h-9 w-9 items-center justify-center rounded-full text-body ${on ? 'ring-1 ring-inset ring-foreground' : ''}`}>{day}</span>
            <span aria-hidden className={`mt-1 h-1 w-1 rounded-full ${dot ? 'bg-[hsl(42_92%_46%)]' : ''}`} />
          </button>
        );
      })}
    </div>
  );
}
