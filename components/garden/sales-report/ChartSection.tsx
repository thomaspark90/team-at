import type { ReactNode } from 'react';

// 세일즈 탭 한 구역 — 제목 · (오른쪽 조작) · 그래프 · 접어둔 표(「표로 보기」). 2026-12-07 대표 결정: 그래프 위, 표는 접어두기.
export default function ChartSection({ title, right, table, children }: { title: string; right?: ReactNode; table?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-6 py-[54px]">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="m-0 text-title">{title}</h2>
        {right}
      </div>
      {children}
      {table && (
        <details className="group">
          <summary className="fc-txt inline-flex cursor-pointer list-none items-center gap-1.5 text-body">
            <span className="inline-block transition-transform group-open:rotate-90">›</span> 표로 보기
          </summary>
          <div className="mt-4">{table}</div>
        </details>
      )}
    </section>
  );
}
