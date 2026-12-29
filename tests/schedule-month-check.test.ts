import { describe, expect, it } from 'vitest';
import { checkStatus, dayChanges, digestOf, requestTargets, requestTitle, sumChanges } from '@/lib/schedule/month-check';

const row = (staffId: number, date: string, kind: 'plan' | 'actual', start?: number, end?: number, store: 'yangjae' | 'pangyo' = 'yangjae') => ({ staffId, date, store, kind, start, end, isOff: start == null });

describe('월말 확인 — 변동은 계획과 실제의 차이', () => {
  it('실제 기록이 없거나 계획과 같으면 변동이 아니다', () => {
    expect(dayChanges([row(1, '2026-12-01', 'plan', 420, 960), row(1, '2026-12-02', 'plan', 420, 960), row(1, '2026-12-02', 'actual', 420, 960)])).toEqual([]);
  });
  it('추가 · 줄어든 · 쉬었음 · 대타를 날짜순으로', () => {
    const list = dayChanges([
      row(1, '2026-12-11', 'plan', 420, 960), row(1, '2026-12-11', 'actual', 420, 900),
      row(1, '2026-12-08', 'plan', 420, 960), row(1, '2026-12-08', 'actual', 420, 1050),
      row(1, '2026-12-20', 'plan', 600, 1140), row(1, '2026-12-20', 'actual'),
      row(1, '2026-12-25', 'actual', 1080, 1200),
    ]);
    expect(list.map((c) => [c.date, c.delta, c.from, c.to])).toEqual([
      ['2026-12-08', 90, '7:00–16:00', '7:00–17:30'],
      ['2026-12-11', -60, '7:00–16:00', '7:00–15:00'],
      ['2026-12-20', -540, '10:00–19:00', '쉬었음'],
      ['2026-12-25', 120, '계획 없음', '18:00–20:00'],
    ]);
    expect(sumChanges(list)).toEqual({ added: 210, reduced: 600, count: 4 });
  });
  it('구간이 여럿인 날은 합쳐서 견준다', () => {
    const list = dayChanges([row(1, '2026-12-03', 'plan', 1020, 1320), row(1, '2026-12-03', 'plan', 420, 600), row(1, '2026-12-03', 'actual', 420, 600), row(1, '2026-12-03', 'actual', 1020, 1260)]);
    expect(list).toMatchObject([{ delta: -60, from: '7:00–10:00, 17:00–22:00', to: '7:00–10:00, 17:00–21:00' }]);
  });
  it('지점이 다르면 따로 센다', () => {
    expect(dayChanges([row(1, '2026-12-03', 'plan', 420, 600), row(1, '2026-12-03', 'actual', 420, 660, 'pangyo')])).toMatchObject([{ store: 'pangyo', delta: 240 }]);
  });
});

describe('월말 확인 — 답의 상태', () => {
  const a = digestOf(dayChanges([row(1, '2026-12-08', 'plan', 420, 960), row(1, '2026-12-08', 'actual', 420, 1050)]));
  it('답한 뒤 내역이 바뀌면 풀린다', () => {
    expect(checkStatus(null, a)).toBe('none');
    expect(checkStatus({ answer: null, digest: '' }, a)).toBe('waiting');
    expect(checkStatus({ answer: 'ok', digest: a }, a)).toBe('ok');
    expect(checkStatus({ answer: 'differs', digest: a }, a)).toBe('differs');
    expect(checkStatus({ answer: 'ok', digest: digestOf([]) }, a)).toBe('changed');
    expect(checkStatus({ answer: 'ok', digest: digestOf([]) }, digestOf([]))).toBe('ok');
  });
  it('받을 사람 — 안 보낸 사람 먼저, 다 보냈으면 답이 없거나 바뀐 사람. 계정 없는 사람은 뺀다', () => {
    const p = (staffId: number, status: 'none' | 'waiting' | 'ok' | 'differs' | 'changed', hasAccount = true) => ({ staffId, status, hasAccount });
    expect(requestTargets([p(1, 'none'), p(2, 'waiting'), p(3, 'none', false)])).toEqual({ first: true, ids: [1] });
    expect(requestTargets([p(1, 'ok'), p(2, 'waiting'), p(3, 'changed'), p(4, 'differs'), p(5, 'none', false)])).toEqual({ first: false, ids: [2, 3] });
  });
  it('문구', () => expect(requestTitle('2026-12', 0)).toBe('12월 근무 변동 0건, 맞나요?'));
});
