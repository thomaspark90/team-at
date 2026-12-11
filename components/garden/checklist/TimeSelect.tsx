// 업무 시각 고르기(2026-12-11) — 10분 단위. 상자 없이 글자처럼 보이고, 누르면 기기의 기본 선택 목록이 뜬다. 맨 위 「시간 없음」으로 지운다.
// 목록은 06:00 부터 시작한다 — 새벽(00:00~05:50)은 거의 안 쓰니 맨 뒤로 돌린다(2026-12-12: 00:00 부터면 한참 내려야 한다)
const START = 36; // 06:00
const TIMES = Array.from({ length: 144 }, (_, n) => (n + START) % 144).map((i) => `${String(Math.floor(i / 6)).padStart(2, '0')}:${i % 6}0`);

export default function TimeSelect({ value, onChange, label, className = '' }: { value: string | null | undefined; onChange: (v: string | null) => void; label: string; className?: string }) {
  return (
    <select
      aria-label={label}
      title="시간"
      className={`cursor-pointer appearance-none bg-transparent tabular-nums outline-none ${value ? '' : 'text-muted-foreground/60'} ${className}`}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value || null)}
    >
      <option value="">{value ? '시간 없음' : '--:--'}</option>
      {TIMES.map((t) => (
        <option key={t} value={t}>
          {t}
        </option>
      ))}
    </select>
  );
}
