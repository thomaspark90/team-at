// 세일즈 선 그래프 배치 계산 — 순수 함수(테스트: tests/sales-line-layout.test.ts).
// 2026-12-07 대표 지시: "깔끔하게 선으로, 각 포인트에 숫자를 작게". 점이 많으면 숫자가 겹치므로
// 우선순위(처음·끝·최고·최저 → 나머지)대로 자리가 나는 것만 남기고, 같은 x의 라벨·끝 라벨은 세로로 밀어낸다.

/** 글자 폭 추정(px) — 숫자·영문·기호는 좁게, 한글은 넓게. SVG 측정 없이 배치하려고 쓴다. */
export function textWidth(s: string, fontSize = 11): number {
  let w = 0;
  for (const ch of s) {
    if (/[0-9.,%+\-]/.test(ch)) w += fontSize * 0.58;
    else if (ch === ' ') w += fontSize * 0.3;
    else if (/[ㄱ-힝]/.test(ch)) w += fontSize * 0.98;
    else w += fontSize * 0.62;
  }
  return w;
}

/**
 * 라벨 고르기 — priority 순서대로 넣되, 이미 고른 라벨과 겹치면 건너뛴다.
 * xs: 각 점의 x(px), widths: 각 라벨 폭(px). ys(선택): 라벨 y(px) — 주면 높이가 lineH 이상 다르면 겹치지 않은 것으로 본다.
 */
export function pickLabels(xs: number[], widths: number[], priority: number[], gap = 4, ys?: number[], lineH = 12): Set<number> {
  const kept: number[] = [];
  for (const i of priority) {
    if (i < 0 || i >= xs.length) continue;
    const ok = kept.every(
      (j) => Math.abs(xs[i] - xs[j]) >= (widths[i] + widths[j]) / 2 + gap || (ys != null && Math.abs(ys[i] - ys[j]) >= lineH),
    );
    if (ok) kept.push(i);
  }
  return new Set(kept);
}

/** 라벨 우선순위 — 처음 · 끝 · 최고 · 최저(0 제외) · extra(예: 각 주 첫날) · (all 이면) 나머지 순서대로. */
export function labelPriority(values: number[], opts: { all: boolean; extra?: number[] } = { all: true }): number[] {
  const n = values.length;
  if (n === 0) return [];
  let hi = 0;
  let lo = -1;
  values.forEach((v, i) => {
    if (v > values[hi]) hi = i;
    if (v > 0 && (lo < 0 || v < values[lo])) lo = i;
  });
  const order = [n - 1, 0, hi, lo, ...(opts.extra ?? [])];
  if (opts.all) for (let i = 0; i < n; i++) order.push(i);
  const seen = new Set<number>();
  return order.filter((i) => i >= 0 && i < n && !seen.has(i) && (seen.add(i), true));
}

/**
 * 세로 밀어내기 — 원하는 y들을 최소 간격 minGap 이상 떨어뜨리고 [lo, hi] 안에 넣는다.
 * 입력 순서대로 결과를 돌려준다. 위(작은 y)부터 아래로 밀고, 아래로 넘치면 위로 되민다.
 */
export function dodge(ys: number[], minGap: number, lo: number, hi: number): number[] {
  const idx = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  const out = idx.map((p) => Math.max(lo, p.y));
  for (let k = 1; k < out.length; k++) out[k] = Math.max(out[k], out[k - 1] + minGap);
  if (out.length && out[out.length - 1] > hi) {
    out[out.length - 1] = hi;
    for (let k = out.length - 2; k >= 0; k--) out[k] = Math.min(out[k], out[k + 1] - minGap);
  }
  const res = Array<number>(ys.length);
  idx.forEach((p, k) => (res[p.i] = out[k]));
  return res;
}

/** 매출 점 라벨 — 만 원 단위로 짧게(10만 원 미만은 소수 한 자리). 판매량은 그대로. */
export const shortWon = (v: number): string => {
  const m = v / 10_000;
  if (m === 0) return '0';
  return Math.abs(m) < 10 ? m.toFixed(1) : Math.round(m).toLocaleString('ko-KR');
};
export const shortCount = (v: number): string => Math.round(v).toLocaleString('ko-KR');

/** 길이 제한 — 넘치면 말줄임. maxPx 는 textWidth 기준. */
export function clip(s: string, maxPx: number, fontSize = 11): string {
  if (textWidth(s, fontSize) <= maxPx) return s;
  let out = '';
  for (const ch of s) {
    if (textWidth(out + ch + '…', fontSize) > maxPx) break;
    out += ch;
  }
  return out + '…';
}
