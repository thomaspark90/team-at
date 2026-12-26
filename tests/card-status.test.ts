import { describe, expect, it } from 'vitest';
import { CARD_GROUP_OF, cardStage, cardStatusRows, daysSince } from '@/lib/garden/card-status';

const base = { id: 'a', bean: '과테말라 두라즈노', createdAt: '2026-12-01T05:18:56.997Z' };
const rv = (at: string, note?: string) => ({ by: 'pg@team-at.space', at, ...(note ? { note } : {}) });

describe('원두카드 요청 단계', () => {
  it('수령 전이면 요청이 나갈 수 없다', () => {
    expect(cardStage(base)).toBe('notReceived');
  });
  it('수령했지만 영문명 미확정 — 임시 영문명이 있어도 확정 전', () => {
    expect(cardStage({ ...base, roastDate: '2026-12-08', beanEn: 'Guatemala Durazno' })).toBe('needEn');
  });
  it('영문명 확정 뒤 요청만 남음', () => {
    expect(cardStage({ ...base, roastDate: '2026-12-08', beanEn: 'Guatemala Durazno', beanEnConfirmed: rv('2026-12-16T02:41:59Z') })).toBe('ready');
  });
  it('요청함 → 인쇄 완료', () => {
    const requested = { ...base, beanEn: 'G', beanEnConfirmed: rv('2026-12-16T02:41:59Z'), cardRequested: rv('2026-12-16T02:42:03Z') };
    expect(cardStage(requested)).toBe('requested');
    expect(cardStage({ ...requested, cardDone: rv('2026-12-20T02:00:00Z') })).toBe('done');
  });
  it("'요청 안 함'으로 닫은 건은 요청으로 세지 않는다", () => {
    expect(cardStage({ ...base, cardRequested: rv('2026-11-24T07:09:00Z', '요청 안 함 — 기존 카드 사용') })).toBe('skipped');
  });
  it('내부 소진용 · 선물은 카드가 없다 — 다만 이미 요청한 기록이 있으면 요청이 우선', () => {
    expect(cardStage({ ...base, internal: true })).toBe('internal');
    expect(cardStage({ ...base, gift: true })).toBe('internal');
    expect(cardStage({ ...base, gift: true, cardRequested: rv('2026-12-16T02:42:03Z') })).toBe('requested');
  });
  it('요청 절차 도입 전(KST 11/12 이전) 발주는 할 일로 세지 않는다', () => {
    expect(cardStage({ ...base, createdAt: '2026-11-11T14:59:00Z' })).toBe('legacy'); // KST 11/11 23:59
    expect(cardStage({ ...base, createdAt: '2026-11-11T15:00:00Z' })).toBe('notReceived'); // KST 11/12 00:00
    expect(CARD_GROUP_OF.legacy).toBe('none');
  });
});

describe('현황 줄', () => {
  it('최근 발주가 위로, 임시 영문명은 내보내지 않는다', () => {
    const rows = cardStatusRows([
      { ...base, id: 'old', orderDate: '2026-11-27', beanEn: 'Temp Name' },
      { ...base, id: 'new', orderDate: '2026-12-21', beanEn: 'Confirmed', beanEnConfirmed: rv('2026-12-22T02:00:00Z') },
    ]);
    expect(rows.map((r) => r.id)).toEqual(['new', 'old']);
    expect(rows[0].beanEn).toBe('Confirmed');
    expect(rows[1].beanEn).toBeNull();
  });
  it('발주일이 없는 구 기록은 저장 시각의 KST 날짜', () => {
    expect(cardStatusRows([{ ...base, createdAt: '2026-11-30T16:00:00Z' }])[0].orderDate).toBe('2026-12-01');
  });
});

describe('지난 날 수', () => {
  it('KST 날짜 기준으로 센다', () => {
    const now = new Date('2026-12-26T01:00:00Z'); // KST 12/26 10:00
    expect(daysSince('2026-12-16T02:42:03Z', now)).toBe(10);
    expect(daysSince('2026-12-25T15:30:00Z', now)).toBe(0); // KST 12/26 00:30
  });
});
