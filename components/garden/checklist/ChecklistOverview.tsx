'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { OverviewDay } from '@/lib/checklist/overview';
import { SHIFT_LABEL, SHIFT_TYPES, type ShiftType } from '@/lib/checklist/types';
import { addDays, dowOf, fmtMd, kstToday } from '@/lib/teaching/kst';
import { STORES, type StoreId } from '@/lib/types';
import UnderlineTabs from './UnderlineTabs';

// 체크리스트 현황(2026-12-11, 시안 B 채택) — 날짜 중심. 하루의 완수율을 먼저 보고, 날짜를 누르면 그날 항목이 나온다.
// 주: 요일 막대 7개 / 월: 달력. 읽기 전용.

type Mode = 'week' | 'month';
const DOWS = ['월', '화', '수', '목', '금', '토', '일'];
const monIndex = (ymd: string) => (new Date(ymd + 'T00:00:00Z').getUTCDay() + 6) % 7; // 월=0
const kstTime = (iso: string) => new Date(iso).toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false });

/** 기준일이 든 주(월~일) 또는 달의 처음·끝 */
function rangeOf(mode: Mode, anchor: string): { from: string; to: string } {
  if (mode === 'week') {
    const from = addDays(anchor, -monIndex(anchor));
    return { from, to: addDays(from, 6) };
  }
  const [y, m] = anchor.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${anchor.slice(0, 8)}01`, to: `${anchor.slice(0, 8)}${String(last).padStart(2, '0')}` };
}
const shiftAnchor = (mode: Mode, anchor: string, dir: 1 | -1) => {
  if (mode === 'week') return addDays(anchor, 7 * dir);
  const [y, m] = anchor.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + dir, 1)).toISOString().slice(0, 10);
};
const rate = (d: OverviewDay) => (d.items ? { done: d.items.filter((i) => i.done).length, total: d.items.length } : null);
const pctOf = (r: { done: number; total: number } | null) => (r && r.total ? Math.round((r.done / r.total) * 100) : null);

export default function ChecklistOverview({ store }: { store: StoreId }) {
  const today = useMemo(() => kstToday(), []);
  const [shiftType, setShiftType] = useState<ShiftType>('open');
  const [mode, setMode] = useState<Mode>('week');
  const [anchor, setAnchor] = useState(today);
  const [days, setDays] = useState<OverviewDay[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  const { from, to } = rangeOf(mode, anchor);

  useEffect(() => setPicked(null), [store]);

  useEffect(() => {
    let live = true;
    setDays(null);
    fetch(`/api/garden-checklist/overview?store=${store}&shiftType=${shiftType}&from=${from}&to=${to}`, { cache: 'no-store' })
      .then(async (r) => {
        const j = await r.json().catch(() => null);
        if (!live) return;
        if (!r.ok || !j) return setError(j?.error ?? '불러오지 못했습니다.');
        setError(null);
        setDays(j.days);
      })
      .catch(() => live && setError('불러오지 못했습니다. 연결을 확인해 주세요.'));
    return () => {
      live = false;
    };
  }, [store, shiftType, from, to]);

  const recorded = (days ?? []).filter((d) => d.items);
  const selected = (days ?? []).find((d) => d.date === picked) ?? recorded[recorded.length - 1] ?? null;

  // 요약 — 완수율 · 전부 한 날 · 가장 자주 빠진 항목
  const summary = useMemo(() => {
    let done = 0;
    let total = 0;
    let perfect = 0;
    const missed = new Map<string, number>();
    for (const d of recorded) {
      const r = rate(d)!;
      done += r.done;
      total += r.total;
      if (r.done === r.total) perfect++;
      d.items!.filter((i) => !i.done).forEach((i) => missed.set(i.label, (missed.get(i.label) ?? 0) + 1));
    }
    const worst = Array.from(missed).sort((a, b) => b[1] - a[1])[0] ?? null;
    return { pct: total ? Math.round((done / total) * 100) : null, perfect, open: recorded.length, worst };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days]);

  const periodLabel = mode === 'week' ? `${fmtMd(from)} ~ ${fmtMd(to)}` : `${Number(anchor.slice(0, 4))}년 ${Number(anchor.slice(5, 7))}월`;
  const canNext = to < today;
  const move = (dir: 1 | -1) => {
    setAnchor((a) => shiftAnchor(mode, a, dir));
    setPicked(null);
  };

  return (
    <div className="space-y-5">
      {/* 조 · 기간 — 밑줄 탭 한 줄, 아래 가는 선 하나(시안 A) */}
      <div className="flex flex-wrap gap-x-8 border-b border-border [&_.fc-index-tab]:-mb-px">
        <UnderlineTabs ariaLabel="조" items={SHIFT_TYPES.map((id) => ({ id, label: SHIFT_LABEL[id] }))} value={shiftType} onSelect={(id) => (setShiftType(id), setPicked(null))} />
        <UnderlineTabs
          ariaLabel="기간"
          items={[
            { id: 'week' as Mode, label: '주' },
            { id: 'month' as Mode, label: '월' },
          ]}
          value={mode}
          onSelect={(id) => {
            setMode(id);
            setAnchor(today);
            setPicked(null);
          }}
        />
      </div>
      <div className="flex items-center gap-2">
        <Link href="/garden/checklist" className="mr-auto min-h-11 content-center text-body text-muted-foreground sm:order-last sm:ml-auto sm:mr-0">
          ‹ 체크리스트로
        </Link>
        <button type="button" className="flex h-10 w-8 items-center justify-center text-title leading-none text-muted-foreground hover:text-foreground disabled:opacity-30" aria-label="이전" onClick={() => move(-1)}>
          ‹
        </button>
        <span className="text-center text-body">{periodLabel}</span>
        <button type="button" className="flex h-10 w-8 items-center justify-center text-title leading-none text-muted-foreground hover:text-foreground disabled:opacity-30" aria-label="다음" disabled={!canNext} onClick={() => move(1)}>
          ›
        </button>
      </div>

      {error && <p className="ta-error text-body">{error}</p>}
      {!error && days === null && <p className="text-body text-muted-foreground">불러오는 중</p>}

      {days !== null && (
        <>
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-md bg-muted/40 p-3">
              <p className="text-caption text-muted-foreground">완수율</p>
              <p className="text-title">{summary.pct == null ? '–' : `${summary.pct}%`}</p>
            </div>
            <div className="rounded-md bg-muted/40 p-3">
              <p className="text-caption text-muted-foreground">전부 한 날</p>
              <p className="text-title">
                {summary.perfect}
                <span className="text-caption text-muted-foreground"> / {summary.open}일</span>
              </p>
            </div>
            <div className="rounded-md bg-muted/40 p-3">
              <p className="text-caption text-muted-foreground">가장 자주 빠짐</p>
              <p className="text-body leading-snug">{summary.worst ? `${summary.worst[0]} (${summary.worst[1]}번)` : '–'}</p>
            </div>
          </div>

          <section className="ta-panel">
            {recorded.length === 0 && <p className="mb-3 text-body text-muted-foreground">이 기간에는 기록이 없습니다.</p>}
            {mode === 'week' ? (
              <div className="grid grid-cols-7 gap-1.5">
                {days.map((d) => {
                  const p = pctOf(rate(d));
                  const on = selected?.date === d.date;
                  return (
                    <button
                      key={d.date}
                      type="button"
                      disabled={p == null}
                      onClick={() => setPicked(d.date)}
                      className={`rounded-md bg-muted/40 py-2 text-center text-caption disabled:opacity-50 ${on ? 'ring-2 ring-foreground' : ''}`}
                    >
                      {dowOf(d.date)}
                      <span className="block text-muted-foreground">{Number(d.date.slice(8, 10))}</span>
                      <span className="mx-auto my-1.5 flex h-14 w-2.5 items-end overflow-hidden rounded-full bg-background">
                        <span className={`block w-full ${p != null && p < 80 ? 'bg-amber-500' : 'bg-emerald-600'}`} style={{ height: `${p ?? 0}%` }} />
                      </span>
                      <span className={p == null ? 'text-muted-foreground' : p === 100 ? 'text-emerald-600' : ''}>{p == null ? '–' : `${p}%`}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-7 gap-1.5">
                {DOWS.map((w) => (
                  <span key={w} className="text-center text-caption text-muted-foreground">
                    {w}
                  </span>
                ))}
                {Array.from({ length: monIndex(days[0]?.date ?? from) }, (_, i) => (
                  <span key={`pad-${i}`} />
                ))}
                {days.map((d) => {
                  const p = pctOf(rate(d));
                  const on = selected?.date === d.date;
                  const full = p === 100;
                  return (
                    <button
                      key={d.date}
                      type="button"
                      disabled={p == null}
                      onClick={() => setPicked(d.date)}
                      className={`flex aspect-square flex-col items-center justify-center rounded-md text-caption ${
                        p == null ? 'text-muted-foreground/50' : full ? 'bg-emerald-600 text-background' : 'bg-muted/40'
                      } ${on ? 'ring-2 ring-foreground ring-offset-1' : ''}`}
                      style={p != null && !full ? { background: `linear-gradient(to top, hsl(160 55% ${p < 80 ? 84 : 76}%) ${p}%, hsl(40 10% 94%) ${p}%)`, color: 'hsl(0 0% 7%)' } : undefined}
                    >
                      {Number(d.date.slice(8, 10))}
                      {p != null && <span className="text-[10px] opacity-80">{p}%</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {selected?.items && (
            <section className="ta-panel">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-body font-medium">
                  {fmtMd(selected.date)} {STORES.find((s) => s.id === store)?.label} {SHIFT_LABEL[shiftType]}
                </h2>
                <p className={`text-body ${selected.items.every((i) => i.done) ? 'text-emerald-600' : 'text-amber-600'}`}>
                  {selected.items.filter((i) => i.done).length} / {selected.items.length}
                  {!selected.submitted && selected.date < today && ' · 미제출'}
                  {!selected.submitted && selected.date === today && ' · 진행 중'}
                </p>
              </div>
              <p className="mt-3 text-caption text-muted-foreground">안 한 항목이 위로</p>
              <ul className="mt-1 divide-y divide-border">
                {[...selected.items]
                  .sort((a, b) => Number(a.done) - Number(b.done))
                  .map((i) => (
                    <li key={i.id} className="flex min-h-14 items-center gap-3 py-2">
                      <span
                        aria-hidden
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] ${i.done ? 'bg-emerald-600 text-background' : 'ring-1 ring-inset ring-amber-500'}`}
                      >
                        {i.done ? '✓' : ''}
                      </span>
                      <span className="min-w-0 flex-1 text-body">{i.label}</span>
                      {/* 오른쪽: 구역, 한 항목은 그 아래 체크한 사람·시각. 안 한 항목은 빈 동그라미로만 표시한다(2026-12-11 '아직' 문구 제거) */}
                      <span className="max-w-[9rem] shrink-0 text-right text-caption leading-tight text-muted-foreground">
                        <span className="block truncate">{i.section}</span>
                        {i.done && (
                          <span className="block truncate">
                            {i.byName}
                            {i.at && ` · ${kstTime(i.at)}`}
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
