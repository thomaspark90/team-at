// 푸어링 줄 이름 — 레시피 보드 카드와 추출 화면이 같이 쓴다.
export const BLOOM_SEC = 35; // 매장 기준 뜸 시간 — 전 레시피 공통(2026-10-30 대표 결정), 푸어 시각을 정한 레시피는 1차 시작까지가 뜸(2026-12-17)

export const pourName = (label: string | undefined, i: number, bloomSec: number = BLOOM_SEC) => {
  const name = label ?? (i === 0 ? '뜸' : `${i}차`);
  return name === '뜸' ? `뜸(${bloomSec}s)` : name;
};
