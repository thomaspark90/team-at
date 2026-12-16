'use client';

import { forwardRef, useState } from 'react';
import type { Worker } from '@/lib/checklist/types';
import { WORKER_IDLE_MIN } from '@/lib/checklist/worker-session';

// 공용 태블릿의 '지금 체크하는 사람' 고르기(2026-12-11) — 고른 이름으로 체크·확정·제안이 남고, 5분 동안 체크가 없으면 다시 묻는다(2026-12-16).
// 오늘 근무표에 있는 사람을 먼저 보여 주고, 대타는 '다른 직원'을 펼쳐 고른다.

const WorkerPicker = forwardRef<HTMLElement, {
  title: string;
  workers: Worker[];
  value: number | null;
  onChange: (staffId: number | null) => void;
  highlight?: boolean; // 고르지 않고 체크하려 했다 — 눈에 띄게
}>(function WorkerPicker({ title, workers, value, onChange, highlight }, ref) {
  const [showOthers, setShowOthers] = useState(false);
  const picked = workers.find((w) => w.id === value) ?? null;
  const onDuty = workers.filter((w) => w.onDuty);
  const others = workers.filter((w) => !w.onDuty);

  const chip = (w: Worker) => (
    <button
      key={w.id}
      type="button"
      className={`min-h-12 min-w-24 rounded-full px-4 text-body ${w.id === value ? 'bg-foreground text-background' : 'shadow-inset'}`}
      aria-pressed={w.id === value}
      onClick={() => {
        onChange(w.id);
        setShowOthers(false);
      }}
    >
      {w.name}
    </button>
  );

  if (picked)
    return (
      <section ref={ref} className="ta-panel flex flex-wrap items-center justify-between gap-3">
        <p className="text-body">
          <span className="text-muted-foreground">{title} · 체크하는 분을 알려주세요 </span>
          <span className="text-body">{picked.name}</span>
        </p>
        <button type="button" className="ta-btn h-12" onClick={() => onChange(null)}>
          이름 선택하기
        </button>
      </section>
    );

  return (
    <section ref={ref} className={`ta-panel ${highlight ? 'ring-2 ring-tone-warn' : ''}`}>
      <h2 className="text-body">{title} · 누가 체크하나요?</h2>
      <p className="mt-1 text-caption text-muted-foreground">고른 이름으로 체크가 남습니다. {WORKER_IDLE_MIN}분 동안 체크하지 않으면 다시 묻습니다.</p>
      {onDuty.length > 0 ? (
        <>
          <p className="ta-label !mb-1 mt-4 normal-case tracking-normal">오늘 근무</p>
          <div className="flex flex-wrap gap-2">{onDuty.map(chip)}</div>
        </>
      ) : (
        <p className="mt-4 text-body text-muted-foreground">오늘 근무표에 등록된 사람이 없습니다. 아래에서 골라 주세요.</p>
      )}
      {others.length > 0 && (
        <div className="mt-4">
          {onDuty.length > 0 && !showOthers ? (
            <button type="button" className="min-h-10 text-caption text-muted-foreground" onClick={() => setShowOthers(true)}>
              다른 직원 (대타) ›
            </button>
          ) : (
            <>
              {onDuty.length > 0 && <p className="ta-label !mb-1 normal-case tracking-normal">다른 직원</p>}
              <div className="flex flex-wrap gap-2">{others.map(chip)}</div>
            </>
          )}
        </div>
      )}
    </section>
  );
});

export default WorkerPicker;
