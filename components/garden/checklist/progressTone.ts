// 진행률을 파스텔 색으로(2026-12-11 대표 지시) — 숫자를 읽지 않아도 색만으로 어디쯤인지 보이게. 복숭아 → 버터 → 연두 → 민트.
export function progressTone(pct: number): string {
  if (pct >= 100) return 'hsl(158 48% 74%)';
  if (pct >= 75) return 'hsl(150 46% 84%)';
  if (pct >= 50) return 'hsl(78 56% 84%)';
  if (pct >= 25) return 'hsl(42 86% 85%)';
  return 'hsl(14 84% 89%)';
}
