import { kstToday } from '@/lib/teaching/kst';
import { shiftMonth } from '@/lib/schedule/month';

// 달 고르기 — 주 고르기와 같은 모양. 고른 달이 가운데, 올해가 아니면 연도를 붙인다.
export default function MonthPicker({ month, onChange }: { month: string; onChange: (month: string) => void }) {
  const year = kstToday().slice(0, 4);
  return (
    <div role="group" aria-label="달 고르기" className="grid w-full grid-cols-3 gap-2 sm:w-[420px]">
      {[-1, 0, 1].map((n) => {
        const m = shiftMonth(month, n);
        return (
          <button
            key={m}
            type="button"
            aria-pressed={n === 0}
            onClick={() => onChange(m)}
            className={`flex h-12 items-center justify-center rounded-full text-body tabular ${n === 0 ? 'text-foreground ring-1 ring-inset ring-foreground' : 'text-muted-foreground hover:text-foreground'}`}
          >
            {m.slice(0, 4) !== year && `${m.slice(2, 4)}년 `}{Number(m.slice(5, 7))}월
          </button>
        );
      })}
    </div>
  );
}
