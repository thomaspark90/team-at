import type { Frequency } from '@/lib/checklist/types';
import { WEEKDAYS } from './weekdays';

/** 「매일」 · 「매주 수」 · 「매월 첫 화」 */
export const freqText = (i: { frequency: Frequency; weekday: number | null; monthWeek?: number }) =>
  i.frequency === 'daily' ? '매일' : i.frequency === 'weekly' ? `매주 ${WEEKDAYS[i.weekday ?? 0]}` : `매월 ${['첫', '둘째', '셋째', '넷째', '마지막'][(i.monthWeek ?? 1) - 1]} ${WEEKDAYS[i.weekday ?? 0]}`;

/** 주간은 파랑, 월간은 빨강(2026-12-16 대표 지정) — span 에 붙인다. 매일은 색이 없다 */
export const freqTone = (f: Frequency) => (f === 'weekly' ? 'ta-tone-info' : f === 'monthly' ? 'ta-tone-bad' : 'text-muted-foreground');
