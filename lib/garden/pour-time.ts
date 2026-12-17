import type { PourStep } from '@/lib/types';

// 푸어 시작 시각(2026-12-17 대표 결정) — 뜸은 늘 0:00, 1차부터 몇 분 몇 초에 붓기 시작하는지. 5초 단위.
// 저장은 이미 있던 PourStep.at('m:ss') 칸을 쓴다. 시각을 아직 안 정한 레시피는 null — 화면은 예전 붓기 표를 그대로 보여준다.
// 화면 · 저장 · 테스트 공용 순수 함수.

export const POUR_TIME_STEP = 5;
export const DEFAULT_FIRST = 35; // 처음 정할 때의 시작값 — 1차 0:35, 35초 간격
export const DEFAULT_GAP = 35;
const TAIL = 20; // 시각을 자동으로 채울 때 마지막 푸어 뒤에 남기는 최소 시간(초) — 직접 옮길 때는 추출 시간 직전까지 된다

export const parseTime = (s: string | null | undefined): number | null => {
  const m = /^(\d+):([0-5]\d)$/.exec((s ?? '').trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
export const fmtTime = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

/** 1차부터의 시작 시각(초). 하나라도 비었거나 순서가 뒤집혔으면 '정하지 않음'(null) */
export function startsOf(pours: PourStep[] | null | undefined): number[] | null {
  if (!pours || pours.length < 2) return null;
  const out: number[] = [];
  for (const p of pours.slice(1)) {
    const t = parseTime(p.at);
    if (t == null || t <= (out[out.length - 1] ?? 0)) return null;
    out.push(t);
  }
  return out;
}

export const sameStarts = (a: number[] | null, b: number[] | null) => (a ?? []).join() === (b ?? []).join();
export const startsText = (s: number[] | null) => (s ? s.map(fmtTime).join(' · ') : '없음');
export const evenStarts = (first: number, gap: number, n: number) => Array.from({ length: n }, (_, i) => first + gap * i);

/** i번째(0 = 1차) 시각을 delta 초 옮긴다 — 뒤 차수도 같은 만큼 따라간다. 앞 차수를 넘거나 추출 시간을 벗어나면 null(옮길 수 없음) */
export function shiftStarts(starts: number[], i: number, delta: number, totalSec: number | null): number[] | null {
  const out = starts.map((s, j) => (j >= i ? s + delta : s));
  if (out[i] <= (out[i - 1] ?? 0)) return null;
  return delta > 0 && totalSec != null && out[out.length - 1] >= totalSec ? null : out;
}

/** 시각을 얹은 푸어링. null 이면 시각을 지운다 */
export function withStarts(pours: PourStep[], starts: number[] | null): PourStep[] {
  return pours.map(({ at: _at, ...p }, i) => {
    if (!starts) return p;
    const t = i === 0 ? 0 : starts[i - 1];
    return t == null ? p : { ...p, at: fmtTime(t) };
  });
}

/** 푸어링 횟수가 바뀌었을 때 — 정해 둔 시각은 그대로 두고, 늘어난 차수는 마지막 간격으로 잇는다. 끝에 시간이 모자라면 같은 간격으로 줄여 다시 편다 */
export function fitStarts(starts: number[], n: number, totalSec: number | null): number[] {
  const len = starts.length;
  if (n <= len) return starts.slice(0, n);
  const gap = len > 1 ? starts[len - 1] - starts[len - 2] : DEFAULT_GAP;
  const out = [...starts, ...evenStarts(starts[len - 1] + gap, gap, n - len)];
  return totalSec == null || out[n - 1] + TAIL <= totalSec ? out : spread(starts[0], gap, n, totalSec);
}

/** 같은 간격으로 펴기 — 마지막 푸어 뒤에 시간이 남도록 간격을 줄인다 */
export function spread(first: number, gap: number, n: number, totalSec: number | null): number[] {
  if (totalSec == null || first + gap * (n - 1) + TAIL <= totalSec) return evenStarts(first, gap, n);
  const tight = Math.floor((totalSec - first) / n / POUR_TIME_STEP) * POUR_TIME_STEP;
  if (tight >= POUR_TIME_STEP) return evenStarts(first, tight, n);
  const even = Math.max(POUR_TIME_STEP, Math.floor(totalSec / (n + 1) / POUR_TIME_STEP) * POUR_TIME_STEP);
  return evenStarts(even, even, n);
}

/** 처음 정할 때 채우는 값 */
export const defaultStarts = (n: number, totalSec: number | null) => spread(DEFAULT_FIRST, DEFAULT_GAP, n, totalSec);

/** 시간축으로 그릴 수 있는 레시피인지 — 시각이 다 있고 마지막 푸어가 추출 시간 안에 있어야 한다 */
export function timelineOf(pours: PourStep[] | null | undefined, totalTime: string | null | undefined): { starts: number[]; total: number } | null {
  const s = startsOf(pours);
  const total = parseTime(totalTime);
  return s && total != null && s[s.length - 1] < total ? { starts: [0, ...s], total } : null;
}
