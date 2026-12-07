// 세일즈 그래프 색 슬롯 — 서버·클라이언트 공용(‘use client’ 파일에 두면 서버에서 값이 아니라 참조로 넘어온다).
// 프로젝트 토큰 --chart-cat-1~6 만 쓴다(2026-12-07 검증: 8색 전부면 7·8번 분홍·주황이 일반 시력 ΔE 12.9로
// 구분 안 됨 → 앞 6색만, 넘치는 항목은 회색 '기타'). 비교 선택도 최대 6개.
export const SLOTS = [1, 2, 3, 4, 5, 6].map((i) => `var(--chart-cat-${i})`);
export const OTHER = 'var(--chart-cat-other)';
export const MAX_SERIES = SLOTS.length;

/** 고정 순서 키 목록 → 색. 앞 6개만 고유색, 나머지는 회색. */
export const colorMap = (orderedKeys: string[]): Record<string, string> =>
  Object.fromEntries(orderedKeys.map((k, i) => [k, SLOTS[i] ?? OTHER]));
