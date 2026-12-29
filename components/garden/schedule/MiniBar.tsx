import type { CrewKey, Seg } from '@/lib/schedule/crews';
import { crewGradient } from './crewColors';

// 미니 시간 막대 — 달력 칸 안에서 하루(from~to 분) 중 근무 구간이 어디인지를 가는 조 색 막대로 보여 준다(2026-12-29 대표 선택 A안 · M1).
// 시각 숫자는 싣지 않는다 — 정확한 시각은 고른 날의 시간 막대(CrewBars)에서 본다.
export default function MiniBar({ segments, crew, from, to }: { segments: Seg[]; crew: CrewKey; from: number; to: number }) {
  const span = to - from;
  return (
    <span aria-hidden className="relative block h-[6px] min-w-0 flex-1">
      {segments.map((s, i) => {
        const a = Math.max(from, s.start);
        const b = Math.min(to, s.end);
        return b > a ? <span key={i} className="absolute inset-y-0 rounded-full" style={{ background: crewGradient(crew), left: `${((a - from) / span) * 100}%`, width: `${((b - a) / span) * 100}%` }} /> : null;
      })}
    </span>
  );
}
