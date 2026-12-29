import { describe, expect, it } from 'vitest';
import { OWNER_EMAIL } from '@/lib/finance/access';
import { alertsOnSubmit, reviewLine, submitAlertText } from '@/lib/checklist/submit-alert';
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
  it('근무 정리 줄은 마감 조에만 — 정리를 끝냈고 기다리는 것도 없으면 붙이지 않는다', () => {
    expect(reviewLine({ rule: 'close', closed: false, waiting: 2 })).toBe('근무 정리 · 추가근무 2건 확인 대기');
    expect(reviewLine({ rule: 'close', closed: false, waiting: 0 })).toBe('오늘 근무 정리도 확인해 주세요');
    expect(reviewLine({ rule: 'close', closed: true, waiting: 1 })).toBe('근무 정리 · 추가근무 1건 확인 대기');
    expect(reviewLine({ rule: 'close', closed: true, waiting: 0 })).toBe('');
    expect(reviewLine({ rule: 'open', closed: false, waiting: 2 })).toBe('');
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
