// 세일즈 탭 숫자 표기 — 금액은 원(공급가액·VAT 별도), 판매량은 개.
export const won = (n: number) => Math.round(n).toLocaleString('ko-KR');
export const cnt = (n: number) => Math.round(n).toLocaleString('ko-KR');
export const pct = (part: number, whole: number) => (whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : '—');
export const signedPct = (v: number | null) => (v == null ? '—' : `${v > 0 ? '+' : ''}${v.toFixed(1)}%`);
/** '2026-12-04' → '12.4' */
export const md = (ymd: string) => `${Number(ymd.slice(5, 7))}.${Number(ymd.slice(8, 10))}`;
