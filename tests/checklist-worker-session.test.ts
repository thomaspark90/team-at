import { describe, expect, it } from 'vitest';
import { dropIdle, msUntilIdle, readPicks, savePicks, type Picks } from '@/lib/checklist/worker-session';

const MIN = 60_000;
const picks: Picks = { pangyo: { id: 2, at: 0 }, yangjae: { id: 5, at: 3 * MIN } };

describe('공용 기기의 지금 체크하는 사람', () => {
  it('마지막 체크 뒤 5분이 되면 그 지점만 비운다', () => {
    expect(dropIdle(picks, 5 * MIN - 1)).toBe(picks);
    expect(dropIdle(picks, 5 * MIN)).toEqual({ yangjae: picks.yangjae });
    expect(dropIdle(picks, 8 * MIN)).toEqual({});
  });
  it('가장 먼저 끝나는 사람까지 남은 시간을 준다', () => {
    expect(msUntilIdle(picks, MIN)).toBe(4 * MIN);
    expect(msUntilIdle(picks, 9 * MIN)).toBe(0);
    expect(msUntilIdle({}, 0)).toBeNull();
  });
  it('새로고침해도 5분 안이면 남고, 지났거나 날이 바뀌었거나 예전 형식이면 다시 고른다', () => {
    const raw = savePicks({ pangyo: { id: 2, at: 0 } }, '2026-12-16');
    expect(readPicks(raw, '2026-12-16', 4 * MIN)).toEqual({ pangyo: { id: 2, at: 0 } });
    expect(readPicks(raw, '2026-12-16', 5 * MIN)).toEqual({});
    expect(readPicks(raw, '2026-12-17', MIN)).toEqual({});
    expect(readPicks(JSON.stringify({ date: '2026-12-16', picked: { pangyo: 2 } }), '2026-12-16', MIN)).toEqual({});
    expect(readPicks('깨진 값', '2026-12-16', MIN)).toEqual({});
  });
});
