import type { RestStage } from '@/lib/garden/roast';

// 로스팅 후 경과일(D+ · +NN) 숙성 단계 색 — 2026-12-12 디자인 시스템 v2 파스텔 상태(ta-tone-*: span 이면 파스텔 칸 + 검은 글자).
// 단계 규칙(7일 미만 숙성 중 · 7~21일 적기 · 22~30일 지남 · 31일~ 오래됨)은 lib/garden/roast.ts 의 restStage.
// 클래스 이름은 반드시 components 아래에 둔다 — Tailwind 가 app · components 만 훑어서(tailwind.config.ts content)
// lib 에만 적은 클래스는 CSS 가 만들어지지 않는다(2026-11-26: lib 에 있던 탓에 주황 글자 · 초록 바탕이 빠져 있었다).

// 파스텔 칸 — 필터커피 장부 · 원두 카드의 D+
export const restClass: Record<RestStage, string> = {
  resting: 'ta-tone-warn',
  peak: 'ta-tone-ok',
  late: 'ta-tone-warn',
  old: 'ta-tone-bad',
};

// 같은 파스텔 칸 — 레시피 보드의 「+NN」(v2: 글자색 상태 폐기)
export const restTextClass: Record<RestStage, string> = {
  resting: 'ta-tone-warn',
  peak: 'ta-tone-ok',
  late: 'ta-tone-warn',
  old: 'ta-tone-bad',
};
