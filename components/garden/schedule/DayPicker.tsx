import { addDays, fmtMd, kstToday } from '@/lib/teaching/kst';

// 날 고르기 — 주 · 달 고르기와 같은 모양. 고른 날이 가운데, 양옆을 누르면 그날이 가운데로 온다. 오늘이 세 칸에 없으면 「오늘」 칸이 하나 더 생긴다.
export default function DayPicker({ date, onChange }: { date: string; onChange: (date: string) => void }) {
  const today = kstToday();
  const far = date < addDays(today, -1) || date > addDays(today, 1);
  const ahead = date > today;
  const cell = 'flex h-12 items-center justify-center whitespace-nowrap rounded-full text-body tabular';
  const back = far && (
    <button type="button" onClick={() => onChange(today)} className={`${cell} text-foreground`}>
      {ahead ? '← 오늘' : '오늘 →'}
    </button>
  );
  return (
    <div role="group" aria-label="날 고르기" className={`grid w-full gap-2 ${far ? 'grid-cols-4 sm:w-[560px]' : 'grid-cols-3 sm:w-[420px]'}`}>
      {ahead && back}
      {[-1, 0, 1].map((n) => {
        const d = addDays(date, n);
        return (
          <button key={d} type="button" aria-pressed={n === 0} onClick={() => onChange(d)} className={`${cell} ${n === 0 ? 'text-foreground ring-1 ring-inset ring-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
            {fmtMd(d)}
          </button>
        );
      })}
      {!ahead && back}
    </div>
  );
}
