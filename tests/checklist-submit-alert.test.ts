import { describe, expect, it } from 'vitest';
import { alertsOnSubmit, submitAlertText } from '@/lib/checklist/submit-alert';

describe('체크리스트 제출 알림', () => {
  it('오픈 · 마감 조만 보낸다', () => {
    expect(alertsOnSubmit({ rule: 'open' })).toBe(true);
    expect(alertsOnSubmit({ rule: 'close' })).toBe(true);
    expect(alertsOnSubmit({ rule: 'middle' })).toBe(false);
    expect(alertsOnSubmit({ rule: 'all' })).toBe(false);
    expect(alertsOnSubmit(undefined)).toBe(false);
  });
  const base = { store: 'pangyo' as const, shiftName: '마감', byName: '홍길동', total: 10 };
  it('다 했으면 모두 완료', () => {
    expect(submitAlertText({ ...base, left: [] })).toEqual({ title: '판교점 마감 제출', body: '10/10 · 홍길동 · 모두 완료' });
  });
  it('안 한 업무는 세 개까지 이름으로', () => {
    expect(submitAlertText({ ...base, left: ['가', '나'] }).body).toBe('8/10 · 홍길동 · 안 함: 가, 나');
    expect(submitAlertText({ ...base, left: ['가', '나', '다', '라', '마'] }).body).toBe('5/10 · 홍길동 · 안 함: 가, 나, 다 외 2개');
  });
});
