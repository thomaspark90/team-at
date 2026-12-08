import { KR_HOLIDAYS } from '@/lib/garden/krHolidays';
import type { Bean, ItemRow } from '@/lib/garden/menu-sales';
import { BEAN_ORDER, BEAN_USAGE_DOSE_G, BEAN_USAGE_LOSS_RATE, shotsOfRow } from '@/lib/garden/bean-usage';

// 원두 사용량 일별 화면(/garden/bean-usage, 2026-12-08 대표 grill 결정).
//  · 기간: 지점의 POS 마지막 판매일부터 거꾸로 14일·30일(업로드 지연이 있어 오늘 기준이 아니다).
//  · 하루 kg = 샷수 × 1샷 20g × (1 + 로스 10%) ÷ 1,000 — 홈 스트립(bean-usage)과 같은 산식·같은 행 규칙(shotsOfRow).
//  · 휴일 = 토·일·공휴일. 휴무 = 그날 POS 행이 하나도 없는 날(막대 없이 '휴무' 표시, 평균에서 뺌).
//  · 조건별 표: 평일/휴일, 그리고 비·기온은 평일 안에서만 비교(휴일 효과가 섞이지 않게).
//    경계는 지표 날씨 분석(weatherSales.simpleImpact)과 같되 비는 두 칸(1mm 미만/이상)으로 합친다.
//    하루라도 있는 구간만 돌려주고, 3일 미만은 화면이 흐리게 그린다.

export const BEAN_DAILY_WINDOWS = [14, 30] as const;
export type BeanDailyWindow = (typeof BEAN_DAILY_WINDOWS)[number];
export const BAND_MIN_DAYS = 3;
export const RAIN_DAY_MM = 1;

export interface WeatherLite {
  tmax: number | null;
  rainMm: number | null;
}

export interface BeanDay {
  date: string; // YYYY-MM-DD
  open: boolean; // POS 행이 있는 날
  holiday: boolean; // 토·일·공휴일
  kg: Record<string, number>; // 원두 → kg(로스 포함)
  totalKg: number;
  tmax: number | null;
  rainMm: number | null;
}

export interface BandRow {
  group: string; // 비교 묶음(평일·휴일 / 평일 중 비 / 평일 중 최고기온)
  label: string;
  days: number;
  kg: Record<string, number>; // 원두 → 하루 평균 kg
  totalKg: number;
}

export interface BeanDailyReport {
  store: string;
  from: string;
  to: string; // POS 마지막 판매일
  windowDays: number;
  beans: Bean[]; // 기간 안에 쓰인 원두(고정 순서)
  days: BeanDay[];
  bands: BandRow[];
  doseG: number;
  lossRate: number;
}

const addDays = (ymd: string, n: number): string =>
  new Date(new Date(ymd + 'T00:00:00Z').getTime() + n * 86_400_000).toISOString().slice(0, 10);

export const isHolidayYmd = (ymd: string): boolean => {
  const dow = new Date(ymd + 'T00:00:00Z').getUTCDay();
  return dow === 0 || dow === 6 || KR_HOLIDAYS.has(ymd);
};

const round2 = (n: number) => Math.round(n * 100) / 100;

const TEMP_BANDS: { label: string; test: (t: number) => boolean }[] = [
  { label: '영하', test: (t) => t < 0 },
  { label: '0–10°', test: (t) => t >= 0 && t < 10 },
  { label: '10–18°', test: (t) => t >= 10 && t < 18 },
  { label: '18–24°', test: (t) => t >= 18 && t < 24 },
  { label: '24–28°', test: (t) => t >= 24 && t < 28 },
  { label: '28–34°', test: (t) => t >= 28 && t < 34 },
  { label: '34° 이상', test: (t) => t >= 34 },
];

function band(group: string, label: string, days: BeanDay[], beans: Bean[]): BandRow | null {
  if (days.length === 0) return null;
  const kg: Record<string, number> = {};
  for (const b of beans) kg[b] = round2(days.reduce((s, d) => s + (d.kg[b] ?? 0), 0) / days.length);
  return { group, label, days: days.length, kg, totalKg: round2(days.reduce((s, d) => s + d.totalKg, 0) / days.length) };
}

/** 지점별 일별 원두 kg + 날씨 + 조건별 평균. 원두 잔수가 없는 지점(판교)은 빠진다. */
export function computeBeanDaily(
  rows: ItemRow[],
  weather: Map<string, WeatherLite>,
  windowDays: number,
  opts: { doseG?: number; lossRate?: number } = {},
): BeanDailyReport[] {
  const doseG = opts.doseG ?? BEAN_USAGE_DOSE_G;
  const lossRate = opts.lossRate ?? BEAN_USAGE_LOSS_RATE;
  const toKg = (shots: number) => (shots * doseG * (1 + lossRate)) / 1000;

  const lastByStore = new Map<string, string>();
  for (const r of rows) {
    const store = r.store ?? '';
    if (!store) continue;
    const cur = lastByStore.get(store);
    if (!cur || r.sale_date > cur) lastByStore.set(store, r.sale_date);
  }

  const out: BeanDailyReport[] = [];
  for (const [store, to] of Array.from(lastByStore)) {
    const from = addDays(to, -(windowDays - 1));
    const open = new Set<string>();
    const shots = new Map<string, Map<Bean, number>>();
    for (const r of rows) {
      if ((r.store ?? '') !== store || r.sale_date < from || r.sale_date > to) continue;
      open.add(r.sale_date);
      const hit = shotsOfRow(r);
      if (!hit) continue;
      const day = shots.get(r.sale_date) ?? new Map<Bean, number>();
      day.set(hit.bean, (day.get(hit.bean) ?? 0) + hit.shots);
      shots.set(r.sale_date, day);
    }

    const used = BEAN_ORDER.filter((b) => Array.from(shots.values()).some((m) => (m.get(b) ?? 0) > 0));
    if (used.length === 0) continue;

    const days: BeanDay[] = [];
    for (let d = from; d <= to; d = addDays(d, 1)) {
      const kg: Record<string, number> = {};
      let total = 0;
      for (const b of used) {
        const v = round2(toKg(shots.get(d)?.get(b) ?? 0));
        kg[b] = v;
        total += v;
      }
      const w = weather.get(d);
      days.push({
        date: d,
        open: open.has(d),
        holiday: isHolidayYmd(d),
        kg,
        totalKg: round2(total),
        tmax: w?.tmax ?? null,
        rainMm: w?.rainMm ?? null,
      });
    }

    const openDays = days.filter((d) => d.open);
    const weekdays = openDays.filter((d) => !d.holiday);
    const bands: BandRow[] = [];
    const push = (b: BandRow | null) => b && bands.push(b);
    push(band('평일·휴일', '평일', weekdays, used));
    push(band('평일·휴일', '휴일(토·일·공휴일)', openDays.filter((d) => d.holiday), used));
    push(band('평일 중 비', '비 안 옴(1mm 미만)', weekdays.filter((d) => d.rainMm != null && d.rainMm < RAIN_DAY_MM), used));
    push(band('평일 중 비', '비 1mm 이상', weekdays.filter((d) => d.rainMm != null && d.rainMm >= RAIN_DAY_MM), used));
    for (const t of TEMP_BANDS) {
      push(band('평일 중 최고기온', t.label, weekdays.filter((d) => d.tmax != null && t.test(d.tmax)), used));
    }

    out.push({ store, from, to, windowDays, beans: used, days, bands, doseG, lossRate });
  }
  return out;
}
