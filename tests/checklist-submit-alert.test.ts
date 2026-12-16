import { describe, expect, it } from 'vitest';
import { OWNER_EMAIL } from '@/lib/finance/access';
import { alertsOnSubmit, submitAlertText } from '@/lib/checklist/submit-alert';
import { submitAlertEmails } from '@/lib/checklist/submit-notify';

describe('체크리스트 제출 알림', () => {
  it('오픈 · 마감 조만 보낸다', () => {
    expect(alertsOnSubmit({ rule: 'open' })).toBe(true);
    expect(alertsOnSubmit({ rule: 'close' })).toBe(true);
    expect(alertsOnSubmit({ rule: 'middle' })).toBe(false);
    expect(alertsOnSubmit({ rule: 'all' })).toBe(false);
    expect(alertsOnSubmit(undefined)).toBe(false);
  });
  it('시험 중에는 대표에게만, 끝나면 운영진 + 관리 담당(겹치면 한 번)', () => {
    expect(submitAlertEmails(['a@x'], ['b@x'], true)).toEqual([OWNER_EMAIL]);
    expect(submitAlertEmails(['a@x', 'B@x'], ['b@x'], false)).toEqual(['a@x', 'b@x']);
  });
  const base = { store: 'pangyo' as const, shiftName: '마감', byName: '홍길동', total: 10 };
  it('다 했으면 모두 완료', () => {
    expect(submitAlertText({ ...base, left: [] })).toEqual({ title: '판교점 마감 제출', body: '10/10 · 홍길동 · 모두 완료' });
  });
  it('안 한 업무는 세 개까지 이름으로', () => {
    expect(submitAlertText({ ...base, left: ['가', '나'] }).body).toBe('8/10 · 홍길동 · 미완료: 가, 나');
    expect(submitAlertText({ ...base, left: ['가', '나', '다', '라', '마'] }).body).toBe('5/10 · 홍길동 · 미완료: 가, 나, 다 외 2개');
  });
});
