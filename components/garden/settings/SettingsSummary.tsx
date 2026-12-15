'use client';

import { STORES } from '@/lib/types';
import { kstToday } from '@/lib/teaching/kst';
import type { HoursByStore } from './useStoreHours';

// 가든 설정 맨 위 요약(D1 — 화면의 면은 이것 하나) — 오늘 두 지점의 영업 · 체크 기한과 아래 묶음으로 가는 밑줄 링크.

const DOW = ['일', '월', '화', '수', '목', '금', '토'];

export interface SectionLink {
  id: string;
  label: string;
}

export default function SettingsSummary({ hours, sections }: { hours: HoursByStore | null; sections: SectionLink[] }) {
  const today = kstToday();
  const dow = new Date(today + 'T00:00:00Z').getUTCDay();
  const stores = STORES.filter((s) => hours?.[s.id]);

  return (
    <section className="ta-surface">
      {stores.length > 0 && (
        <>
          <p className="text-caption text-muted-foreground">
            오늘 {Number(today.slice(5, 7))}월 {Number(today.slice(8, 10))}일 {DOW[dow]}요일
          </p>
          <dl className="mt-3 grid gap-x-10 gap-y-4 sm:grid-cols-2">
            {stores.map((s) => {
              const h = hours![s.id]!.hours[dow];
              const limit = hours![s.id]!.deadlines[dow];
              return (
                <div key={s.id} className="min-w-0">
                  <dt className="text-caption text-muted-foreground">{s.label}</dt>
                  <dd className="mt-0.5">
                    {!h ? (
                      <span className="text-title text-muted-foreground">미정</span>
                    ) : h.closed ? (
                      <span className="text-title">
                        <span className="ta-tone-warn">정기 휴무</span>
                      </span>
                    ) : (
                      <>
                        <span className="tabular block text-title">
                          {h.open} ~ {h.close}
                        </span>
                        <span className="tabular block text-caption text-muted-foreground">체크 기한 {limit ?? '자정'}</span>
                      </>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        </>
      )}
      {/* 아래 묶음으로 바로 가기 — 화면 안 하위 묶음이라 밑줄(D4) */}
      <nav aria-label="설정 묶음" className={`ta-utabs ${stores.length > 0 ? 'mt-5' : ''}`}>
        {sections.map((s) => (
          <a key={s.id} href={`#${s.id}`} className="ta-utab">
            {s.label}
          </a>
        ))}
      </nav>
    </section>
  );
}
