'use client';

import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BAND_MIN_DAYS, BEAN_DAILY_WINDOWS, type BeanDailyReport, type BeanDailyWindow } from '@/lib/garden/bean-usage-daily';

// 원두 사용량 일별 화면(2026-12-08 grill 결정) — 그래프·표는 회계 '지표'(components/finance/Dashboard) 디자인을 따른다:
// 점선 격자·축 글자 11·차트 변수 색·제목+캡션 한 줄·칸 사이 54px. 표는 가로 괘선만(fc-shade-t).
//  위: 날마다 원두별 kg 쌓은 막대 — 휴일(토·일·공휴일) 음영, 휴무(POS 없음)는 '휴무' 표시.
//  아래: 같은 날짜 축에 강수 막대(mm) + 최고기온 선(℃) — 지표 「강수 × 일 매출」과 같은 틀.
//  두 그래프는 좌우 축 폭을 같게 둬서 날짜 칸이 정확히 맞물린다.

const GRID = 'var(--chart-grid-stroke)';
const AXIS = 'var(--chart-axis-text)';
const LINE = 'var(--chart-actual-line)';
const CAT = ['var(--chart-cat-1)', 'var(--chart-cat-2)', 'var(--chart-cat-3)', 'var(--chart-cat-4)'];
const HOLIDAY_FILL = 'var(--chart-grid-stroke)';
const axisTick = { fontSize: 11, fill: AXIS };
const AXIS_W = 48;
const MARGIN = { top: 16, right: 16, bottom: 4, left: 8 };

const STORE_LABEL: Record<string, string> = { pangyo: '판교', yangjae: '양재천' };
const BEAN_SHORT: Record<string, string> = { '스테이(메인)': '스테이', '라이트(시즈널)': '라이트', 디카페인: '디카페인' };
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const md = (ymd: string) => `${Number(ymd.slice(5, 7))}.${Number(ymd.slice(8, 10))}`;
const dayLabel = (ymd: string) => `${md(ymd)} ${DOW[new Date(ymd + 'T00:00:00Z').getUTCDay()]}`;
const kg = (v: number) => `${v.toFixed(1)}kg`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function ChartTooltip({ active, payload, label, fmt }: any) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  return (
    <div className="rounded-md border border-border bg-background px-2.5 py-1.5 text-caption shadow-none">
      <div className="mb-1 text-muted-foreground">
        {label}
        {row?.holiday ? ' · 휴일' : ''}
        {row && !row.open ? ' · 휴무' : ''}
      </div>
      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      {payload.map((p: any) => (
        <div key={p.dataKey} className="flex items-center justify-between gap-3 tabular text-foreground">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span className="h-2 w-2 shrink-0 rounded-[2px]" style={{ background: p.color || p.fill }} aria-hidden />
            {p.name}
          </span>
          <span>{p.value == null ? '—' : fmt(p.value, p.name)}</span>
        </div>
      ))}
    </div>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <section className="pb-[54px] pt-[54px] first:pt-0 last:pb-0">
      <div className="px-1.5 pb-3">
        <h3 className="m-0 text-title text-foreground">{title}</h3>
        {subtitle && <p className="mt-0.5 text-caption text-muted-foreground">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

export default function BeanUsageDaily() {
  const [win, setWin] = useState<BeanDailyWindow>(14);
  const [data, setData] = useState<Record<number, BeanDailyReport[]>>({});
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (data[win]) return;
    setErr(null);
    fetch(`/api/garden-bean-usage/daily?days=${win}`, { cache: 'no-store' })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? `조회 실패 (${r.status})`);
        setData((d) => ({ ...d, [win]: j.stores ?? [] }));
      })
      .catch((e) => setErr(e instanceof Error ? e.message : '조회 실패'));
  }, [win, data]);

  const stores = data[win];

  const toggle = (
    <div className="inline-flex gap-1 ta-seg">
      {BEAN_DAILY_WINDOWS.map((w) => (
        <button
          key={w}
          type="button"
          onClick={() => setWin(w)}
          className={`ta-seg-item px-3 py-1 text-body transition-colors ${win === w ? 'ta-seg-on' : ''}`}
        >
          최근 {w}일
        </button>
      ))}
    </div>
  );

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {toggle}
        {stores?.[0] && <StaleNote to={stores[0].to} />}
      </div>
      {err && <p className="m-0 text-body text-destructive">{err}</p>}
      {!stores && !err && <p className="m-0 text-body text-muted-foreground">불러오는 중…</p>}
      {stores && stores.length === 0 && <p className="m-0 text-body text-muted-foreground">원두 판매 자료가 없습니다.</p>}
      {stores?.map((s) => <StoreBlock key={s.store} report={s} />)}
    </div>
  );
}

function StaleNote({ to }: { to: string }) {
  const today = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);
  const lag = Math.round((new Date(today + 'T00:00:00Z').getTime() - new Date(to + 'T00:00:00Z').getTime()) / 86_400_000);
  return (
    <span className="text-caption text-muted-foreground">
      POS {md(to)}까지 반영{lag > 1 ? ` · ${lag}일 밀림` : ''}
    </span>
  );
}

function StoreBlock({ report: s }: { report: BeanDailyReport }) {
  const rows = useMemo(
    () =>
      s.days.map((d) => {
        const r: Record<string, string | number | boolean | null> = {
          p: dayLabel(d.date),
          holiday: d.holiday,
          open: d.open,
          강수량: d.rainMm,
          최고기온: d.tmax,
        };
        for (const b of s.beans) r[BEAN_SHORT[b] ?? b] = d.open ? d.kg[b] ?? 0 : null;
        return r;
      }),
    [s],
  );
  const beanNames = s.beans.map((b) => BEAN_SHORT[b] ?? b);
  const open = s.days.filter((d) => d.open);
  const holidays = s.days.filter((d) => d.holiday).length;
  const closed = s.days.length - open.length;
  const avg = open.length ? open.reduce((a, d) => a + d.totalKg, 0) / open.length : 0;
  const rainy = s.days.filter((d) => (d.rainMm ?? 0) >= 1).length;
  const xAxis = <XAxis dataKey="p" tick={axisTick} stroke={AXIS} interval="preserveStartEnd" minTickGap={16} />;
  // 휴일·휴무 음영 — 위아래 그래프에 같은 칸을 깐다
  const shade = (withLabel: boolean) =>
    s.days.map((d) => {
      if (!d.holiday && d.open) return null;
      const x = dayLabel(d.date);
      return (
        <ReferenceArea
          key={d.date}
          x1={x}
          x2={x}
          fill={HOLIDAY_FILL}
          fillOpacity={d.open ? 0.6 : 0.25}
          stroke="none"
          ifOverflow="extendDomain"
          label={withLabel && !d.open ? { value: '휴무', position: 'insideTop', fontSize: 11, fill: AXIS } : undefined}
        />
      );
    });

  return (
    <div>
      <Section
        title={`원두 사용량 · ${STORE_LABEL[s.store] ?? s.store}`}
        subtitle={`${md(s.from)}~${md(s.to)} · 영업일 ${open.length}일 하루 평균 ${kg(avg)} · 음영=휴일(토·일·공휴일) ${holidays}일${closed ? ` · 휴무 ${closed}일` : ''} · 막대=원두별 kg(1샷 ${s.doseG}g·로스 ${Math.round(s.lossRate * 100)}% 포함)`}
      >
        <ResponsiveContainer width="100%" height={300}>
          <ComposedChart data={rows} margin={MARGIN}>
            {shade(true)}
            <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
            {xAxis}
            <YAxis yAxisId="left" tickFormatter={(v) => `${v}kg`} tick={axisTick} stroke={AXIS} width={AXIS_W} />
            <YAxis yAxisId="right" orientation="right" tick={false} stroke="transparent" width={AXIS_W} />
            <Tooltip content={<ChartTooltip fmt={(v: number) => kg(Number(v))} />} />
            <Legend wrapperStyle={{ fontSize: 11, color: AXIS }} />
            {beanNames.map((n, i) => (
              <Bar key={n} yAxisId="left" dataKey={n} stackId="kg" fill={CAT[i % CAT.length]} maxBarSize={22} isAnimationActive={false} />
            ))}
          </ComposedChart>
        </ResponsiveContainer>
      </Section>

      <Section title="날씨" subtitle={`같은 날짜 · 막대=강수량(오른쪽 축, 비 1mm 이상 ${rainy}일) · 선=최고기온 · Open-Meteo`}>
        <ResponsiveContainer width="100%" height={220}>
          <ComposedChart data={rows} margin={MARGIN}>
            {shade(false)}
            <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
            {xAxis}
            <YAxis yAxisId="left" tickFormatter={(v) => `${v}°`} tick={axisTick} stroke={AXIS} width={AXIS_W} />
            <YAxis yAxisId="right" orientation="right" tickFormatter={(v) => `${v}mm`} tick={axisTick} stroke={AXIS} width={AXIS_W} />
            <Tooltip content={<ChartTooltip fmt={(v: number, name?: string) => (name === '강수량' ? `${v}mm` : `${Number(v).toFixed(1)}°`)} />} />
            <Legend wrapperStyle={{ fontSize: 11, color: AXIS }} />
            <Bar yAxisId="right" dataKey="강수량" fill={CAT[0]} fillOpacity={0.45} maxBarSize={22} isAnimationActive={false} />
            <Line yAxisId="left" type="monotone" dataKey="최고기온" stroke={LINE} strokeWidth={1.5} dot={{ r: 2, fill: LINE }} isAnimationActive={false} connectNulls />
          </ComposedChart>
        </ResponsiveContainer>
      </Section>

      <Section
        title="조건별 하루 평균"
        subtitle={`휴무일 제외 · 비·기온은 평일 안에서만 비교(휴일 효과가 섞이지 않게) · ${BAND_MIN_DAYS}일 미만은 흐리게 — 참고만`}
      >
        <BandTable report={s} beanNames={beanNames} />
      </Section>
    </div>
  );
}

function BandTable({ report: s, beanNames }: { report: BeanDailyReport; beanNames: string[] }) {
  let lastGroup = '';
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] border-collapse text-body">
        <thead>
          <tr className="text-caption text-muted-foreground">
            <th className="py-2 text-left font-normal">조건</th>
            <th className="py-2 text-right font-normal">일수</th>
            {beanNames.map((n) => (
              <th key={n} className="py-2 text-right font-normal">
                {n}(kg/일)
              </th>
            ))}
            <th className="py-2 text-right font-normal">합계(kg/일)</th>
          </tr>
        </thead>
        <tbody>
          {s.bands.map((b) => {
            const head = b.group !== lastGroup;
            lastGroup = b.group;
            const faint = b.days < BAND_MIN_DAYS;
            return (
              <Fragment key={b.group + b.label}>
                {head && (
                  <tr className="fc-shade-t">
                    <td colSpan={beanNames.length + 3} className="pb-1 pt-4 text-caption text-muted-foreground">
                      {b.group}
                    </td>
                  </tr>
                )}
                <tr className={`fc-shade-t tabular ${faint ? 'text-muted-foreground/50' : ''}`}>
                  <td className="py-2">{b.label}</td>
                  <td className="py-2 text-right">{b.days}일</td>
                  {s.beans.map((bean) => (
                    <td key={bean} className="py-2 text-right">
                      {(b.kg[bean] ?? 0).toFixed(1)}
                    </td>
                  ))}
                  <td className="py-2 text-right">{b.totalKg.toFixed(1)}</td>
                </tr>
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
