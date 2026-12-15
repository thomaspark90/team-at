'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { brandLabel, type Brand } from '@/lib/finance/types';
import type { BoardMatrix, SlotState } from '@/lib/finance/boardTodos';
import { useMonthCtx } from './MonthShell';
import Chevron from '@/components/garden/checklist/Chevron';

// 전체 자료 현황 매트릭스 — 행=연·월, 열=자료 종류(대표 스프레드시트 레퍼런스, 2026-08-02).
// 월별로 하나씩 눌러보지 않아도 미입력 칸이 한눈에 보이게. 셀 클릭 = 그 달 선택 + 해당 화면 이동.
// 데이터는 월 배지와 같은 집계(computeBoardMatrix)라 배지·보드와 숫자가 항상 일치한다.

const POS_LABEL: Record<string, string> = {
  yangjae: 'POS 양재천',
  pangyo: 'POS 판교',
  '': 'POS',
};

export default function StatusMatrix({
  brand,
  unitId,
  store,
  initialData,
}: {
  brand: Brand;
  unitId?: string;
  // 가든 지점 페이지 — POS 열을 이 지점만 노출(각 지점은 자기 지점 POS 자료만 요청, 2026-08-08)
  store?: string;
  // 서버 컴포넌트가 미리 집계한 매트릭스 — 있으면 첫 화면부터 완성본이 뜬다('불러오는 중' 깜빡임 제거)
  initialData?: BoardMatrix;
}) {
  const ctx = useMonthCtx();
  const [data, setData] = useState<BoardMatrix | null>(initialData ?? null);
  const [error, setError] = useState<string | null>(null);
  // 날짜 정렬 — 기본 최신이 위(내림차순), '월' 헤더 클릭으로 토글
  const [desc, setDesc] = useState(true);
  // 연도별 접기 — 기간이 데이터 시작(2024년~)까지 늘어나 행이 30개를 넘으므로,
  // 올해만 펼치고 과거 연도는 접어둔다. 연 헤더 행 클릭으로 토글(2026-08-20).
  const currentYear = String(new Date().getFullYear());
  const [openYears, setOpenYears] = useState<Set<string>>(new Set([currentYear]));
  const toggleYear = (y: string) =>
    setOpenYears((prev) => {
      const n = new Set(prev);
      if (n.has(y)) n.delete(y);
      else n.add(y);
      return n;
    });

  const hasInitial = initialData !== undefined;
  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/finance/board/matrix?brand=${brand}${store ? `&store=${store}` : ''}`);
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || '현황을 불러오지 못했어요.');
      setData(j as BoardMatrix);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [brand, store]);

  useEffect(() => {
    if (!hasInitial) load();
  }, [load, hasInitial]);

  // 셀 클릭 — 그 달을 선택하고 아래 월별 보드로 스크롤(업로드 액션은 보드 칸에서)
  const goMonth = (ym: string, anchor: string) => {
    ctx?.setYm(ym);
    // setYm 반영 후 스크롤 — 다음 프레임에
    requestAnimationFrame(() => document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  const fmtYm = (ym: string) => `${ym.slice(0, 4)}년 ${Number(ym.slice(5))}월`;
  const missingTotal = data
    ? data.rows.reduce(
        (n, r) =>
          n +
          Object.values(r.slots).filter((s) => s !== 'full').length +
          data.posStores.filter((st) => !r.pos[st]).length +
          (r.uncl > 0 ? 1 : 0) +
          (r.confirmed ? 0 : 1),
        0
      )
    : 0;

  return (
    <details open className="ta-panel group">
      <summary className="cursor-pointer select-none list-none text-title font-medium [&::-webkit-details-marker]:hidden">
        {brandLabel(brand)} · 전체 자료 현황
        {data && (
          <span className={`ml-2 text-caption font-normal ${missingTotal === 0 ? 'ta-tone-ok' : 'text-muted-foreground'}`}>
            {missingTotal === 0 ? '전부 완료' : `남은 항목 ${missingTotal}개`}
          </span>
        )}
        <Chevron className="ml-2 align-middle text-muted-foreground group-open:rotate-180" />
      </summary>
      <p className="mb-6 mt-1 text-body text-muted-foreground">
        연·월 × 자료 종류의 미입력 현황이에요. 칸을 누르면 그 달로 이동해요.{' '}
        <span className="text-body">
          <span className="ta-tone-ok">✓ 완료</span> · <span className="ta-tone-warn">◐ 일부만</span> ·{' '}
          <span className="rounded-full bg-tone-warn/60 px-2 text-foreground">자료 업로드 필요 = 미입력</span>
        </span>
      </p>

      {error && <p className="ta-error text-body">⚠ {error}</p>}
      {!data && !error && <p className="text-body text-muted-foreground">불러오는 중…</p>}

      {data && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-body">
            <thead>
              <tr className="border-b border-foreground text-caption uppercase tracking-[0.04em] text-muted-foreground">
                <th className="sticky left-0 bg-background px-2 py-2 text-left font-normal">
                  <button
                    onClick={() => setDesc((d) => !d)}
                    className="inline-flex items-center gap-1 uppercase tracking-[0.04em] hover:text-foreground"
                    title="클릭해서 날짜 정렬 방향 전환"
                  >
                    날짜 <span aria-hidden>{desc ? '↓' : '↑'}</span>
                    <span className="sr-only">{desc ? '내림차순(최신 먼저)' : '오름차순(과거 먼저)'}</span>
                  </button>
                </th>
                {data.slots.map((s) => (
                  <th key={s.key} className="whitespace-nowrap px-2 py-2 text-center font-normal">{s.label}</th>
                ))}
                {data.posStores.map((st) => (
                  <th key={`pos-${st}`} className="whitespace-nowrap px-2 py-2 text-center font-normal">{POS_LABEL[st] ?? 'POS'}</th>
                ))}
                <th className="whitespace-nowrap px-2 py-2 text-center font-normal">지출 자료 분류</th>
                <th className="whitespace-nowrap px-2 py-2 text-center font-normal">월 확정</th>
              </tr>
            </thead>
            <tbody>
              {(() => {
                const ordered = desc ? [...data.rows].reverse() : data.rows;
                // 연도별 그룹 — 순서를 유지한 채 연이 바뀌는 지점마다 헤더 행을 끼운다
                const groups: { year: string; rows: typeof ordered }[] = [];
                for (const r of ordered) {
                  const y = r.ym.slice(0, 4);
                  const g = groups[groups.length - 1];
                  if (g && g.year === y) g.rows.push(r);
                  else groups.push({ year: y, rows: [r] });
                }
                const missingOf = (rows: typeof ordered) =>
                  rows.reduce(
                    (n, r) =>
                      n +
                      Object.values(r.slots).filter((st) => st !== 'full').length +
                      data.posStores.filter((st) => !r.pos[st]).length +
                      (r.uncl > 0 ? 1 : 0) +
                      (r.confirmed ? 0 : 1),
                    0
                  );
                const colCount = 1 + data.slots.length + data.posStores.length + 2;
                return groups.flatMap((g) => {
                  const open = openYears.has(g.year);
                  const missing = missingOf(g.rows);
                  const header = (
                    <tr key={`y-${g.year}`} className="border-t border-border bg-muted/40">
                      <td colSpan={colCount} className="p-0">
                        <button
                          onClick={() => toggleYear(g.year)}
                          className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-caption font-medium hover:bg-muted/60"
                          aria-expanded={open}
                        >
                          <Chevron open={open} />
                          {g.year}년
                          <span className="font-normal text-muted-foreground">
                            {g.rows.length}개월{missing > 0 ? ` · 미입력 ${missing}개` : ' · 전부 완료'}
                          </span>
                        </button>
                      </td>
                    </tr>
                  );
                  return open ? [header, ...g.rows.map(renderRow)] : [header];
                });
              })()}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );

  function renderRow(r: BoardMatrix['rows'][number]) {
    if (!data) return null; // 호출 지점에서 data 확인 후 들어오지만 타입 좁힘용
    return (
                <tr key={r.ym} className="border-t border-border">
                  <td className="sticky left-0 whitespace-nowrap bg-background px-2 py-1.5 text-body text-muted-foreground">
                    {fmtYm(r.ym)}
                  </td>
                  {data.slots.map((s) => (
                    <Cell key={s.key} state={r.slots[s.key]} onClick={() => goMonth(r.ym, 'monthly-board')} />
                  ))}
                  {data.posStores.map((st) => (
                    <Cell key={`pos-${st}`} state={r.pos[st] ? 'full' : 'missing'} onClick={() => goMonth(r.ym, 'pos')} />
                  ))}
                  {/* 분류 — 미분류 건수, 클릭 시 그 달 미분류 필터로 */}
                  <td className="px-1 py-1 text-center">
                    {r.uncl > 0 ? (
                      <Link
                        href={`/finance/classify?ym=${r.ym}&brand=${brand}&unclassified=1`}
                        className="inline-block min-w-[52px] rounded-full bg-tone-warn/60 px-1.5 py-0.5 text-caption font-medium text-foreground hover:bg-tone-warn"
                      >
                        {r.uncl.toLocaleString('ko-KR')}건
                      </Link>
                    ) : r.hasData ? (
                      <span className="text-foreground">✓</span>
                    ) : (
                      <span className="text-muted-foreground/50">—</span>
                    )}
                  </td>
                  {/* 월 확정 */}
                  <td className="px-1 py-1 text-center">
                    {r.confirmed ? (
                      <span className="text-foreground">✓</span>
                    ) : r.hasData ? (
                      <Link
                        href={`/finance/close?unit=${unitId ?? (brand === 'staffmeal' ? 'staffmeal' : 'yangjae')}`}
                        className="inline-block rounded-full bg-tone-warn/60 px-2 py-0.5 text-caption text-foreground hover:bg-tone-warn"
                      >
                        미확정
                      </Link>
                    ) : (
                      <span className="text-muted-foreground/50">—</span>
                    )}
                  </td>
                </tr>
    );
  }
}

function Cell({ state, onClick }: { state: SlotState; onClick: () => void }) {
  if (state === 'full') {
    return (
      <td className="px-1 py-1 text-center">
        <button onClick={onClick} className="text-foreground hover:opacity-70" aria-label="완료 — 그 달로 이동">
          ✓
        </button>
      </td>
    );
  }
  if (state === 'partial') {
    return (
      <td className="px-1 py-1 text-center">
        <button onClick={onClick} className="text-foreground hover:opacity-70" aria-label="일부만 입력 — 그 달로 이동">
          ◐
        </button>
      </td>
    );
  }
  return (
    <td className="px-1 py-1 text-center">
      <button
        onClick={onClick}
        aria-label="미입력 — 그 달로 이동"
        className="w-full min-w-[52px] whitespace-nowrap rounded-full bg-tone-warn/60 px-1.5 py-0.5 text-caption text-foreground transition-colors hover:bg-tone-warn"
      >
        자료 업로드 필요
      </button>
    </td>
  );
}
