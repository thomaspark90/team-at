import { describe, expect, it } from 'vitest';
import { identityConfirmed } from '@/lib/account/identity-check';

describe('가입 승인 본인 확인', () => {
  it('true 로 명시한 요청만 통과한다', () => {
    expect(identityConfirmed({ identityConfirmed: true })).toBe(true);
  });
  it('누락 · 다른 값은 막는다', () => {
    for (const b of [undefined, null, {}, { identityConfirmed: false }, { identityConfirmed: 'true' }, { identityConfirmed: 1 }]) {
      expect(identityConfirmed(b)).toBe(false);
    }
  });
});
