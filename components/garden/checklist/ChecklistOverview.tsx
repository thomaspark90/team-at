'use client';

import { useEffect, useMemo, useState } from 'react';
import type { OverviewDay } from '@/lib/checklist/overview';
import { byDueTime } from '@/lib/checklist/logic';
import type { ShiftType } from '@/lib/checklist/types';
import { addDays, fmtMd, kstToday } from '@/lib/teaching/kst';
import { STORES, type StoreId } from '@/lib/types';
import PillTabs from './PillTabs';

// 체크리스트 현황(2026-12-11, 시안 B 채택) — 날짜 중심. 하루의 완수율을 먼저 보고, 날짜를 누르면 그날 항목이 나온다.
// 주 · 월 모두 같은 달력 칸(주는 한 줄). 읽기 전용.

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
  const [shifts, setShifts] = useState<{ key: ShiftType; name: string }[]>([]); // 그 지점의 조(직접 만든다 — 2026-12-11)
  const shiftName = shifts.find((s) => s.key === shiftType)?.name ?? '';
  useEffect(() => {
    let live = true;
    fetch(`/api/garden-checklist/shifts?store=${store}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => {
        if (!live || !Array.isArray(j?.shifts)) return;
        setShifts(j.shifts);
        setShiftType((cur) => (j.shifts.some((s: { key: string }) => s.key === cur) ? cur : (j.shifts[0]?.key ?? cur)));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [store]);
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
      {/* 머리 카드 — 설정 화면 상자와 같은 짜임(2026-12-11): 맨 위에 조 알약과 오른쪽 「주 · 월」, 아래에 작은 라벨 + 값과 완수율 숫자 */}
      <section className="rounded-surface bg-muted/50 px-5 pb-5 pt-4">
        <div className="flex items-center justify-between gap-3">
          <PillTabs<ShiftType> ariaLabel="조" items={shifts.map((s) => ({ id: s.key, label: s.name }))} value={shiftType} onSelect={(id) => (setShiftType(id), setPicked(null))} />
          <div role="tablist" aria-label="기간" className="flex shrink-0 text-body">
            {(['week', 'month'] as Mode[]).map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={mode === id}
                className={`h-10 w-8 ${mode === id ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                onClick={() => {
                  setMode(id);
                  setAnchor(today);
                  setPicked(null);
                }}
              >
                {id === 'week' ? '주' : '월'}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-6 flex items-end justify-between gap-4">
          <dl className="flex min-w-0 gap-6">
            <div className="shrink-0">
              <dt className="text-caption text-muted-foreground">전부 한 날</dt>
              <dd className="text-body">
                {summary.perfect} / {summary.open}일
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-caption text-muted-foreground">가장 자주 빠짐</dt>
              <dd className="truncate text-body">{summary.worst ? `${summary.worst[0]} (${summary.worst[1]}번)` : '–'}</dd>
            </div>
          </dl>
          <p className="tabular shrink-0 text-display leading-[0.85]" aria-label="완수율">
            {summary.pct ?? '–'}
            {summary.pct != null && <span className="ml-1 text-body tracking-normal">%</span>}
          </p>
        </div>
      </section>
      <div className="flex items-center justify-center gap-2">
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
          <section>
            {recorded.length === 0 && <p className="mb-3 text-body text-muted-foreground">이 기간에는 기록이 없습니다.</p>}
            {/* 주 · 월 모두 같은 달력 칸(요일 머리줄 + 날짜 · 완수율, 아래에서 차오르는 면) — 주는 한 줄(2026-12-11) */}
            {(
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
                      className={`flex aspect-square max-h-16 w-full flex-col items-center justify-center rounded-2xl text-caption ${
                        p == null ? 'text-muted-foreground/50' : full ? 'bg-tone-ok text-foreground' : 'bg-muted/40'
                      } ${on ? 'ring-2 ring-inset ring-foreground' : ''}`}
                      style={p != null && !full ? { background: `linear-gradient(to top, hsl(160 55% ${p < 80 ? 84 : 76}%) ${p}%, hsl(40 10% 94%) ${p}%)`, color: 'hsl(0 0% 7%)' } : undefined}
                    >
                      {Number(d.date.slice(8, 10))}
                      {p != null && <span className="text-caption opacity-80">{p}%</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {selected?.items && (
            <section className="pt-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-body">
                  {fmtMd(selected.date)} {STORES.find((s) => s.id === store)?.label} {shiftName}
                </h2>
                <p className={`text-body ${selected.items.every((i) => i.done) ? 'ta-tone-ok' : 'ta-tone-warn'}`}>
                  {selected.items.filter((i) => i.done).length} / {selected.items.length}
                  {!selected.submitted && selected.date < today && ' · 미제출'}
                  {!selected.submitted && selected.date === today && ' · 진행 중'}
                </p>
              </div>
              <p className="mt-3 text-caption text-muted-foreground">안 한 업무가 위로 · 시각 순</p>
              <ul className="mt-1">
                {/* 안 한 업무가 위, 그 안에서는 시각 순(2026-12-29 대표 지시) — 시각이 없는 업무는 맨 아래 */}
                {byDueTime(selected.items)
                  .sort((a, b) => Number(a.done) - Number(b.done))
                  .map((i) => (
                    <li key={i.id} className="flex min-h-14 items-center gap-3 py-2">
                      {selected.items?.some((x) => x.dueTime) && <span className="w-10 shrink-0 text-caption tabular-nums text-muted-foreground">{i.dueTime ?? ''}</span>}
                      <span
                        aria-hidden
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-caption ${i.done ? 'bg-tone-ok text-foreground' : 'ring-1 ring-inset ring-muted-foreground/40'}`}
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
