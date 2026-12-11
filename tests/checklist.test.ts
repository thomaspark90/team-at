import { describe, it, expect } from 'vitest';
import { canTakeOver, overrideFromMembers, NO_OVERRIDE, pickLead, resolveCrew, type CrewPerson } from '@/lib/checklist/assignment';
import { assignmentsFor, deadlineOf, isPastDeadline, categoryOf, categoryTabs, groupBySection, isClosedDay, isDeviceFor, isEnabledStore, isMissed, itemsDue, photoCutoff, unfinishedItems } from '@/lib/checklist/logic';
import { insertAtSectionEnd, moveItem, moveSection, moveSectionTo, renameSection, renumber } from '@/lib/checklist/ordering';
import type { ChecklistItem } from '@/lib/checklist/types';
import { buildOverview, dateRange } from '@/lib/checklist/overview';
import type { Shift } from '@/lib/schedule/types';

const shift = (o: Partial<Shift>): Shift => ({
  id: 1, date: '2026-11-10', store: 'pangyo', staffId: 1, kind: 'plan', isOff: false, source: 'app', uncertain: false, start: 420, end: 960, ...o,
});
const item = (o: Partial<ChecklistItem>): ChecklistItem => ({
  id: 1, store: 'pangyo', shiftType: 'open', section: '커피', label: '항목', detail: '', frequency: 'daily', weekday: null,
  photoRequired: false, active: true, origin: 'sheet', sortOrder: 10, ...o,
});
const pub = () => true;

describe('근무표로 배정', () => {
  const day = [
    shift({ id: 1, staffId: 1, start: 420, end: 960 }), // 7–16 오픈
    shift({ id: 2, staffId: 2, start: 600, end: 960 }), // 10–16
    shift({ id: 3, staffId: 3, start: 600, end: 1140 }), // 10–19 마감
  ];
  it('가장 일찍 시작 = 오픈, 가장 늦게 끝남 = 마감, 나머지 = 미들', () => {
    expect(assignmentsFor(day, 'pangyo', '2026-11-10', pub)).toEqual({ open: [1], middle: [2], close: [3], all: [1, 2, 3] });
  });
  it('같은 시각에 시작한 사람은 모두 오픈', () => {
    const r = assignmentsFor([...day, shift({ id: 4, staffId: 4, start: 420, end: 840 })], 'pangyo', '2026-11-10', pub);
    expect(r.open).toEqual([1, 4]);
  });
  it('혼자 근무하면 두 장 다', () => {
    expect(assignmentsFor([shift({})], 'pangyo', '2026-11-10', pub)).toEqual({ open: [1], middle: [], close: [1], all: [1] });
  });
  it('실제 근무가 계획을 이긴다 — 쉬기로 바뀐 오픈 인원에겐 안 준다', () => {
    const off = shift({ id: 9, staffId: 1, kind: 'actual', isOff: true, start: undefined, end: undefined });
    expect(assignmentsFor([...day, off], 'pangyo', '2026-11-10', pub).open).toEqual([2, 3]);
  });
  it('배포 전 계획이면 배정하지 않는다', () => {
    expect(assignmentsFor(day, 'pangyo', '2026-11-10', () => false)).toEqual({ open: [], middle: [], close: [], all: [] });
  });
  it('다른 지점·다른 날은 섞지 않는다', () => {
    const r = assignmentsFor([...day, shift({ id: 5, staffId: 5, store: 'yangjae', start: 300 }), shift({ id: 6, staffId: 6, date: '2026-11-11', start: 300 })], 'pangyo', '2026-11-10', pub);
    expect(r.open).toEqual([1]);
  });
  it('분할 근무는 한 번만 센다', () => {
    const r = assignmentsFor([shift({ id: 1, start: 420, end: 600 }), shift({ id: 2, start: 840, end: 960 })], 'pangyo', '2026-11-10', pub);
    expect(r).toEqual({ open: [1], middle: [], close: [1], all: [1] });
  });
});

describe('정기 휴무', () => {
  it('양재 월요일만 휴무', () => {
    expect(isClosedDay('yangjae', '2026-11-09')).toBe(true); // 월
    expect(isClosedDay('yangjae', '2026-11-10')).toBe(false);
    expect(isClosedDay('pangyo', '2026-11-09')).toBe(false);
  });
});

describe('그날 항목', () => {
  const items = [
    item({ id: 1, label: '매일', sortOrder: 30 }),
    item({ id: 2, label: '화요일', frequency: 'weekly', weekday: 2, sortOrder: 20 }),
    item({ id: 3, label: '수요일', frequency: 'weekly', weekday: 3 }),
    item({ id: 4, label: '첫 화요일', frequency: 'monthly', weekday: 2, sortOrder: 10 }),
    item({ id: 5, label: '꺼짐', active: false }),
  ];
  it('첫째 주 화요일', () => {
    expect(itemsDue(items, '2026-11-03').map((i) => i.id)).toEqual([4, 2, 1]);
  });
  it('둘째 주 화요일엔 월간 항목이 빠진다', () => {
    expect(itemsDue(items, '2026-11-10').map((i) => i.id)).toEqual([2, 1]);
  });
  it('몇째 주 — 셋째 화요일 · 마지막 화요일', () => {
    const m = (monthWeek: number) => [item({ id: 9, frequency: 'monthly', weekday: 2, monthWeek })];
    expect(itemsDue(m(3), '2026-11-17')).toHaveLength(1);
    expect(itemsDue(m(3), '2026-11-10')).toHaveLength(0);
    expect(itemsDue(m(5), '2026-11-24')).toHaveLength(1); // 11월 화요일은 3·10·17·24 — 넷째이자 마지막
    expect(itemsDue(m(4), '2026-11-24')).toHaveLength(1);
    expect(itemsDue(m(5), '2026-11-17')).toHaveLength(0);
    expect(itemsDue(m(5), '2026-12-29')).toHaveLength(1); // 12월은 화요일이 다섯 번 — 다섯째가 마지막
    expect(itemsDue(m(4), '2026-12-29')).toHaveLength(0);
  });
  it('요일이 아니면 매일 항목만', () => {
    expect(itemsDue(items, '2026-11-13').map((i) => i.id)).toEqual([1]);
  });
});

describe('제출 판정', () => {
  const items = [item({ id: 1 }), item({ id: 2, photoRequired: true })];
  it('체크 없으면 막는다', () => {
    expect(unfinishedItems(items, [{ itemId: 1, status: 'done', hasPhoto: false }]).map((i) => i.id)).toEqual([2]);
  });
  it('사진 필수 항목은 사진 없이 완료로 칠 수 없다', () => {
    const r = unfinishedItems(items, [
      { itemId: 1, status: 'done', hasPhoto: false },
      { itemId: 2, status: 'done', hasPhoto: false },
    ]);
    expect(r.map((i) => i.id)).toEqual([2]);
  });
  it('사진이 있거나, 못 한 사유가 있으면 통과', () => {
    expect(unfinishedItems(items, [{ itemId: 1, status: 'skipped', hasPhoto: false }, { itemId: 2, status: 'done', hasPhoto: true }])).toEqual([]);
    expect(unfinishedItems(items, [{ itemId: 1, status: 'done', hasPhoto: false }, { itemId: 2, status: 'skipped', hasPhoto: false }])).toEqual([]);
  });
});

describe('구역 묶기', () => {
  it('순서를 유지해 이어 붙인다', () => {
    const g = groupBySection([{ section: 'A' }, { section: 'A' }, { section: 'B' }]);
    expect(g.map((x) => [x.section, x.items.length])).toEqual([['A', 2], ['B', 1]]);
  });
});

const person = (o: Partial<CrewPerson> & { id: number }): CrewPerson => ({ name: `직원${o.id}`, linked: true, dutyTag: null, joinedOn: null, ...o });

describe('책임자 자동 선정', () => {
  it('매니저 → 서브 매니저 → 태그 없음', () => {
    expect(pickLead([person({ id: 1 }), person({ id: 2, dutyTag: 'sub_manager' }), person({ id: 3, dutyTag: 'manager' })])).toBe(3);
    expect(pickLead([person({ id: 1 }), person({ id: 2, dutyTag: 'sub_manager' })])).toBe(2);
  });
  it('태그 순서는 목록이 정한다 — 새 태그를 맨 위에 두면 그 사람이 먼저, 목록에 없는 태그는 뒤', () => {
    expect(pickLead([person({ id: 1, dutyTag: 'manager' }), person({ id: 2, dutyTag: 'd_new' })], ['d_new', 'manager'])).toBe(2);
    expect(pickLead([person({ id: 1, dutyTag: 'ghost' }), person({ id: 2, dutyTag: 'sub_manager' })], ['manager', 'sub_manager'])).toBe(2);
  });
  it('같은 등급이면 입사일 빠른 사람, 공란은 뒤로', () => {
    expect(pickLead([person({ id: 1 }), person({ id: 2, joinedOn: '2026-05-01' }), person({ id: 3, joinedOn: '2026-01-01' })])).toBe(3);
  });
  it('입사일도 없으면 이름 순', () => {
    expect(pickLead([person({ id: 1, name: '한지우' }), person({ id: 2, name: '김보영' })])).toBe(2);
  });
  it('계정이 없으면 매니저여도 뒤로 — 제출할 수 있는 사람이 책임자', () => {
    expect(pickLead([person({ id: 1, dutyTag: 'manager', linked: false }), person({ id: 2 })])).toBe(2);
  });
  it('아무도 없으면 없음', () => {
    expect(pickLead([])).toBeNull();
  });
});

describe('조 구성', () => {
  const people = new Map([1, 2, 3, 4].map((id) => [id, person({ id })]));
  it('수정이 없으면 자동 제안 그대로', () => {
    expect(resolveCrew([1, 2], NO_OVERRIDE, [], people)).toEqual({ memberIds: [1, 2], leadId: 1 });
  });
  it('운영진 추가·제외가 자동 제안을 이긴다', () => {
    const r = resolveCrew([1, 2], { added: [3], removed: [1], leadStaffId: null }, [], people);
    expect(r.memberIds).toEqual([2, 3]);
    expect(r.leadId).toBe(2);
  });
  it('지정 책임자가 우선, 조에서 빠지면 자동 선정으로', () => {
    expect(resolveCrew([1, 2], { ...NO_OVERRIDE, leadStaffId: 2 }, [], people).leadId).toBe(2);
    expect(resolveCrew([1, 2], { added: [], removed: [2], leadStaffId: 2 }, [], people).leadId).toBe(1);
  });
  it('대신 맡은 사람이 조에 합류한다', () => {
    expect(resolveCrew([], NO_OVERRIDE, [4], people)).toEqual({ memberIds: [4], leadId: 4 });
  });
  it('명부에 없는 id 는 무시한다', () => {
    expect(resolveCrew([9], NO_OVERRIDE, [], people)).toEqual({ memberIds: [], leadId: null });
  });
});

describe('조 수정값 만들기', () => {
  it('자동 제안과 같으면 추가·제외가 없다', () => {
    expect(overrideFromMembers([1, 2], [], [1, 2], null)).toEqual({ added: [], removed: [], leadStaffId: null });
  });
  it('뺀 사람은 제외, 넣은 사람은 추가, 대신 맡은 사람은 추가로 치지 않는다', () => {
    expect(overrideFromMembers([1, 2], [4], [2, 3, 4], 3)).toEqual({ added: [3], removed: [1], leadStaffId: 3 });
  });
  it('조에 없는 책임자 지정은 버린다', () => {
    expect(overrideFromMembers([1], [], [1], 9).leadStaffId).toBeNull();
  });
});

describe('대신 맡기 자격', () => {
  const staff = { active: true, stores: ['pangyo' as const] };
  it('소속 지점 직원, 계정에 지점이 지정된 직원, 운영진', () => {
    expect(canTakeOver({ editor: false, staff, stores: [] }, 'pangyo')).toBe(true);
    expect(canTakeOver({ editor: false, staff: { active: true, stores: ['yangjae', 'pangyo'] }, stores: [] }, 'pangyo')).toBe(true);
    expect(canTakeOver({ editor: false, staff: { active: true, stores: ['yangjae'] }, stores: ['pangyo'] }, 'pangyo')).toBe(true);
    expect(canTakeOver({ editor: true, staff: { active: true, stores: ['yangjae'] }, stores: [] }, 'pangyo')).toBe(true);
  });
  it('다른 지점 직원·퇴사자·명부 미연결은 안 된다', () => {
    expect(canTakeOver({ editor: false, staff, stores: [] }, 'yangjae')).toBe(false);
    expect(canTakeOver({ editor: false, staff: { active: false, stores: ['pangyo'] }, stores: [] }, 'pangyo')).toBe(false);
    expect(canTakeOver({ editor: true, staff: null, stores: [] }, 'pangyo')).toBe(false);
  });
});

describe('운영 범위와 미제출', () => {
  it('시범은 판교만', () => {
    expect(isEnabledStore('pangyo')).toBe(true);
    expect(isEnabledStore('yangjae')).toBe(false);
  });
  it('지난날 미제출만 미제출로 친다', () => {
    expect(isMissed('pangyo', '2026-12-11', '2026-12-12', null)).toBe(true);
    expect(isMissed('pangyo', '2026-12-12', '2026-12-12', null)).toBe(false);
    expect(isMissed('pangyo', '2026-12-11', '2026-12-12', '2026-12-11T10:00:00Z')).toBe(false);
  });
  it('운영 시작 전 날짜와 미운영 지점은 치지 않는다', () => {
    expect(isMissed('pangyo', '2026-12-10', '2026-12-12', null)).toBe(false);
    expect(isMissed('yangjae', '2026-12-11', '2026-12-12', null)).toBe(false);
  });
});

describe('카테고리 탭', () => {
  const cats = [
    { id: 1, name: '일반' },
    { id: 2, name: '청소' },
    { id: 3, name: '기타' },
  ];
  const its = [
    { id: 10, categoryId: 1 },
    { id: 11, categoryId: 1 },
    { id: 12, categoryId: 2 },
    { id: 13, categoryId: null }, // 비어 있으면 첫 카테고리
    { id: 14, categoryId: 99 }, // 지워진 카테고리도 첫 카테고리
  ];
  it('비었거나 지워진 카테고리는 첫 카테고리로 본다', () => {
    expect(categoryOf({ categoryId: null }, cats)).toBe(1);
    expect(categoryOf({ categoryId: 99 }, cats)).toBe(1);
    expect(categoryOf({ categoryId: 2 }, cats)).toBe(2);
    expect(categoryOf({ categoryId: 2 }, [])).toBeNull();
  });
  it('항목이 있는 카테고리만 순서대로, 진행률은 처리한 항목 비율', () => {
    const tabs = categoryTabs(its, [{ itemId: 10 }, { itemId: 13 }], cats);
    expect(tabs.map((t) => t.name)).toEqual(['일반', '청소']); // 기타는 항목이 없어 빠진다
    expect(tabs[0]).toMatchObject({ total: 4, finished: 2, pct: 50 });
    expect(tabs[1]).toMatchObject({ total: 1, finished: 0, pct: 0 });
  });
});

describe('현황 집계', () => {
  const base = { store: 'pangyo' as const, shiftType: 'open' as const, section: '환경', detail: '', frequency: 'daily' as const, weekday: null, photoRequired: false, active: true, origin: 'app' as const };
  const its: ChecklistItem[] = [
    { ...base, id: 1, label: '가', sortOrder: 0 },
    { ...base, id: 2, label: '나', sortOrder: 1 },
  ];
  it('기록이 없는 지난 날은 전부 안 함, 운영 전·미래는 기록 없음', () => {
    const days = buildOverview(['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-14'], {
      store: 'pangyo',
      today: '2026-12-13',
      items: its,
      runs: [{ id: 7, date: '2026-12-12', submitted: false, snapshot: null }],
      checks: [{ runId: 7, itemId: 1, done: true, byName: '한지우', at: '2026-12-12T01:00:00Z' }],
    });
    expect(days[0].items).toBeNull(); // 운영 시작(12/11) 전
    expect(days[1].items?.map((i) => i.done)).toEqual([false, false]);
    expect(days[2].items?.map((i) => i.done)).toEqual([true, false]);
    expect(days[3].items).toBeNull(); // 미래
  });
  it('기간은 양끝을 포함한다', () => {
    expect(dateRange('2026-12-07', '2026-12-09')).toEqual(['2026-12-07', '2026-12-08', '2026-12-09']);
  });
});

describe('체크 마감 시각', () => {
  const dl = { pangyo: Array(7).fill('19:00'), yangjae: [ '22:00', null, '19:00', '19:00', '19:00', '22:00', '22:00' ] };
  it('마감 시각이 지나면 누구도 체크할 수 없다', () => {
    expect(isPastDeadline('19:00', '2026-12-11', '2026-12-11', '18:59')).toBe(false);
    expect(isPastDeadline('19:00', '2026-12-11', '2026-12-11', '19:00')).toBe(true);
    expect(isPastDeadline('19:00', '2026-12-10', '2026-12-11', '09:00')).toBe(true); // 지난 날짜
    expect(isPastDeadline(null, '2026-12-11', '2026-12-11', '23:59')).toBe(false); // 없으면 자정까지
  });
  it('요일별로 다르다 — 양재천 목 19:00 · 금 22:00', () => {
    expect(deadlineOf(dl, 'yangjae', '2026-12-10')).toBe('19:00'); // 목
    expect(deadlineOf(dl, 'yangjae', '2026-12-11')).toBe('22:00'); // 금
    expect(deadlineOf(dl, 'yangjae', '2026-12-14')).toBeNull(); // 월
    expect(deadlineOf(dl, 'pangyo', '2026-12-13')).toBe('19:00'); // 일
  });
});

describe('공용 기기', () => {
  it('지정된 지점에서만 공용 기기다 — 그 지점에서는 근무자 이름을 골라야 기록된다', () => {
    expect(isDeviceFor({ deviceStores: ['yangjae'] }, 'yangjae')).toBe(true);
    expect(isDeviceFor({ deviceStores: ['yangjae'] }, 'pangyo')).toBe(false);
    expect(isDeviceFor({ deviceStores: [] }, 'yangjae')).toBe(false);
  });
});

describe('사진 보관', () => {
  it('90일 전이 기준선이다', () => {
    expect(photoCutoff(new Date('2026-11-06T00:00:00Z'))).toBe('2026-08-08T00:00:00.000Z');
  });
});

describe('항목 순서', () => {
  const list = [
    { id: 1, section: 'A' },
    { id: 2, section: 'A' },
    { id: 3, section: 'B' },
    { id: 4, section: 'C' },
  ];
  const ids = (l: { id: number }[]) => l.map((i) => i.id);
  it('다른 항목 앞·뒤로 옮긴다', () => {
    expect(ids(moveItem(list, 1, { targetId: 2, place: 'after' }))).toEqual([2, 1, 3, 4]);
    expect(ids(moveItem(list, 4, { targetId: 1, place: 'before' }))).toEqual([4, 1, 2, 3]);
  });
  it('옮겨 간 자리의 구역을 따른다', () => {
    expect(moveItem(list, 1, { targetId: 3, place: 'after' }).find((i) => i.id === 1)?.section).toBe('B');
  });
  it('자기 자신이나 없는 대상이면 그대로', () => {
    expect(moveItem(list, 1, { targetId: 1, place: 'after' })).toBe(list);
    expect(moveItem(list, 1, { targetId: 9, place: 'after' })).toBe(list);
  });
  it('구역을 통째로 옮기고 끝에서는 그대로', () => {
    expect(ids(moveSection(list, 1, -1))).toEqual([3, 1, 2, 4]);
    expect(ids(moveSection(list, 0, 1))).toEqual([3, 1, 2, 4]);
    expect(moveSection(list, 0, -1)).toBe(list);
    expect(moveSection(list, 2, 1)).toBe(list);
  });
  it('구역 끝에 넣고, 없는 구역이면 맨 끝에', () => {
    expect(ids(insertAtSectionEnd(list, { id: 5, section: 'A' }))).toEqual([1, 2, 5, 3, 4]);
    expect(ids(insertAtSectionEnd(list, { id: 5, section: 'Z' }))).toEqual([1, 2, 3, 4, 5]);
  });
  it('구역 이름은 그 묶음만 바꾼다', () => {
    const split = [{ id: 1, section: 'A' }, { id: 2, section: 'B' }, { id: 3, section: 'A' }];
    expect(renameSection(split, 0, 'X').map((i) => i.section)).toEqual(['X', 'B', 'A']);
  });
  it('10 간격으로 번호를 매긴다', () => {
    expect(renumber(list).map((i) => i.sortOrder)).toEqual([10, 20, 30, 40]);
  });
});

describe('묶음 끌어서 옮기기', () => {
  const list = [item({ id: 1, section: 'A' }), item({ id: 2, section: 'A' }), item({ id: 3, section: 'B' }), item({ id: 4, section: 'C' })];
  const ids = (l: ChecklistItem[]) => l.map((i) => i.id);
  it('첫 묶음을 맨 뒤로', () => expect(ids(moveSectionTo(list, 0, { targetId: 2, place: 'after' }))).toEqual([3, 4, 1, 2]));
  it('맨 뒤 묶음을 맨 앞으로', () => expect(ids(moveSectionTo(list, 2, { targetId: 0, place: 'before' }))).toEqual([4, 1, 2, 3]));
  it('가운데 앞으로', () => expect(ids(moveSectionTo(list, 0, { targetId: 2, place: 'before' }))).toEqual([3, 1, 2, 4]));
  it('자기 자신이면 그대로', () => expect(moveSectionTo(list, 1, { targetId: 1, place: 'after' })).toBe(list));
});
