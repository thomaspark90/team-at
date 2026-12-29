import { describe, expect, it } from 'vitest';
import { afterFailure, matchPin, pinHash, readGrant, signGrant, UNLOCK_MINUTES } from '@/lib/checklist/manage-lock';

const S = 'secret';
const MIN = 60_000;
const rows = [
  { email: 'a@team-at.space', pin_hash: pinHash(S, 'a@team-at.space', '4821') },
  { email: 'b@team-at.space', pin_hash: pinHash(S, 'B@team-at.space', '0007') },
];

describe('공용 태블릿 설정 잠금', () => {
  it('등록한 4자리만 맞는다', () => {
    expect(matchPin(S, '4821', rows)).toBe('a@team-at.space');
    expect(matchPin(S, '0007', rows)).toBe('b@team-at.space');
    expect(matchPin(S, '1234', rows)).toBeNull();
    expect(matchPin('other', '4821', rows)).toBeNull();
    expect(matchPin(S, '4821', [])).toBeNull();
  });
  it('같은 번호라도 사람마다 저장 값이 다르고 번호가 그대로 남지 않는다', () => {
    expect(pinHash(S, 'a@team-at.space', '4821')).not.toBe(pinHash(S, 'b@team-at.space', '4821'));
    expect(rows[0].pin_hash).not.toContain('4821');
  });
  it('연 계정 · 지점에서만, 10분 동안', () => {
    const g = signGrant(S, 'u1', 'pangyo', 0);
    expect(readGrant(S, g, 'u1', UNLOCK_MINUTES * MIN - 1)).toEqual({ store: 'pangyo', until: UNLOCK_MINUTES * MIN });
    expect(readGrant(S, g, 'u1', UNLOCK_MINUTES * MIN)).toBeNull();
    expect(readGrant(S, g, 'u2', 0)).toBeNull();
    expect(readGrant('other', g, 'u1', 0)).toBeNull();
  });
  it('고친 표식은 받지 않는다', () => {
    const [, exp, sig] = signGrant(S, 'u1', 'pangyo', 0).split('.');
    expect(readGrant(S, `yangjae.${exp}.${sig}`, 'u1', 0)).toBeNull();
    expect(readGrant(S, `pangyo.${Number(exp) + MIN}.${sig}`, 'u1', 0)).toBeNull();
    expect(readGrant(S, undefined, 'u1', 0)).toBeNull();
    expect(readGrant(S, 'pangyo', 'u1', 0)).toBeNull();
  });
  it('5번 틀리면 10분 잠근다', () => {
    expect(afterFailure(0, 0)).toEqual({ failed: 1, lockedUntil: null, left: 4 });
    expect(afterFailure(3, 0)).toEqual({ failed: 4, lockedUntil: null, left: 1 });
    expect(afterFailure(4, 0)).toEqual({ failed: 0, lockedUntil: 10 * MIN, left: 0 });
  });
});
