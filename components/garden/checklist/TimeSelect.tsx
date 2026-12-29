// 업무 시각 고르기(2026-12-11) — 기본 10분 단위, 체크리스트 업무는 step={5} 로 5분 단위(2026-12-16). 상자 없이 글자처럼 보이고, 누르면 기기의 기본 선택 목록이 뜬다. 맨 위 「시간 없음」으로 지운다.
// 목록은 06:00 부터 시작한다 — 새벽(00:00~05:50)은 거의 안 쓰니 맨 뒤로 돌린다(2026-12-12: 00:00 부터면 한참 내려야 한다)
const START = 6 * 60; // 06:00
const DAY = 24 * 60;
const times = (step: number) =>
  Array.from({ length: DAY / step }, (_, n) => (START + n * step) % DAY).map((m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
const TIMES = { 5: times(5), 10: times(10) };

export default function TimeSelect({ value, onChange, label, step = 10, className = '' }: { value: string | null | undefined; onChange: (v: string | null) => void; label: string; step?: 5 | 10; className?: string }) {
  return (
    <select
      aria-label={label}
      title="시간"
      className={`cursor-pointer appearance-none bg-transparent tabular-nums outline-none ${value ? '' : 'text-muted-foreground/60'} ${className}`}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value || null)}
    >
      <option value="">{value ? '시간 없음' : '--:--'}</option>
      {TIMES[step].map((t) => (
        <option key={t} value={t}>
          {t}
        </option>
      ))}
    </select>
  );
}
