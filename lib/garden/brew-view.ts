// 추출 화면 푸어 시간축의 보기(2026-12-17 대표 결정, 시안 5-1 · 5-2 둘 다 쓰기) — bar = 옅은 막대(기본), line = 밑줄.
// 내리는 사람마다가 아니라 기기마다 기억한다(2026-12-17 대표 지시).
export type BrewView = 'bar' | 'line';
const KEY = 'garden-brew-view';

export const readBrewView = (): BrewView => {
  try {
    return localStorage.getItem(KEY) === 'line' ? 'line' : 'bar';
  } catch {
    return 'bar';
  }
};
export const saveBrewView = (v: BrewView) => {
  try {
    localStorage.setItem(KEY, v);
  } catch {
    // 저장 공간을 못 쓰는 기기 — 이번에 연 동안만 적용된다
  }
};
