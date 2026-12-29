import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { alertForToday, alertText, isMorning } from '@/lib/checklist/alerts';
import archive from '@/lib/checklist/archive-2026-12-11.json';
import { archiveSources } from '@/lib/checklist/archive';
import { isCrewDecided, NO_OVERRIDE } from '@/lib/checklist/assignment';
import { MAX_DRAFTS, mergeOrder, parsePaste, splitDuplicates } from '@/lib/checklist/drafts';
import { daysToFreeze } from '@/lib/checklist/freeze';
import { toColumns } from '@/lib/checklist/item-columns';
import { buildOverview } from '@/lib/checklist/overview';
import { loadCrews } from '@/lib/checklist/crew';
import { openRun } from '@/lib/checklist/queries';
import type { ChecklistItem } from '@/lib/checklist/types';
import { STORES } from '@/lib/types';

const item = (o: Partial<ChecklistItem>): ChecklistItem => ({
  id: 1, store: 'pangyo', shiftType: 'open', section: '커피', label: '항목', detail: '', frequency: 'daily', weekday: null,
  photoRequired: false, active: true, origin: 'app', sortOrder: 10, ...o,
});

describe('여러 줄 붙여넣기', () => {
  it('카테고리 · 시간 · 반복 · 사진 · 하는 방법을 읽는다', () => {
    const r = parsePaste('# 커피 세팅\n7:30 호퍼 체결\n그라인더 개시\n  첫 샷 두 번은 버리기\n  도징 확인\n- 호퍼 세척 (매주 수)\n[청소]\n☐ 바닥 물걸레 (매월 첫 화, 사진)', '');
    expect(r.problems).toEqual([]);
    expect(r.drafts).toMatchObject([
      { section: '커피 세팅', label: '호퍼 체결', dueTime: '07:30', frequency: 'daily' },
      { section: '커피 세팅', label: '그라인더 개시', detail: '첫 샷 두 번은 버리기\n도징 확인' },
      { section: '커피 세팅', label: '호퍼 세척', frequency: 'weekly', weekday: 3, detail: '' },
      { section: '청소', label: '바닥 물걸레', frequency: 'monthly', weekday: 2, monthWeek: 1, photoRequired: true },
    ]);
  });
  it('모르는 괄호는 이름에 남기고, 카테고리가 없거나 시간이 어긋난 줄은 알려 준다', () => {
    const r = parsePaste('이름만\n# 바\n07:33 원두\n우유 채우기 (냉장고)', '');
    expect(r.drafts.map((d) => d.label)).toEqual(['우유 채우기 (냉장고)']);
    expect(r.problems.map((p) => p.line)).toEqual([1, 3]);
  });
  it('시간은 5분 단위까지 받는다', () => {
    const r = parsePaste('# 바\n7:35 원두\n07:05 우유', '');
    expect(r.problems).toEqual([]);
    expect(r.drafts.map((d) => d.dueTime)).toEqual(['07:35', '07:05']);
  });
});

describe('중복과 순서', () => {
  it('카테고리 · 이름 · 반복이 같으면 이미 있는 업무', () => {
    const { fresh, duplicates } = splitDuplicates([item({ label: 'A' })], [item({ label: ' A ' }), item({ label: 'A', frequency: 'weekly', weekday: 2 }), item({ label: 'B' }), item({ label: 'B' })]);
    expect(fresh).toHaveLength(2);
    expect(duplicates).toHaveLength(2);
  });
  it('새 업무는 자기 카테고리 끝에, 보관한 업무는 맨 뒤', () => {
    const cur = [item({ id: 1, section: '가' }), item({ id: 2, section: '나' }), item({ id: 3, section: '가', active: false })];
    expect(mergeOrder(cur, [item({ id: 9, section: '가' })]).map((i) => i.id)).toEqual([1, 9, 2, 3]);
  });
});

describe('예전 목록', () => {
  it('167개 모두 골라 담을 수 있는 값이다', () => {
    const sources = archiveSources(STORES);
    expect(sources.reduce((n, s) => n + s.drafts.length, 0)).toBe(archive.length);
    expect(archive).toHaveLength(167);
    for (const s of sources) {
      expect(s.drafts.length).toBeLessThanOrEqual(MAX_DRAFTS);
      for (const d of s.drafts) expect(typeof toColumns({ ...d, monthWeek: d.frequency === 'monthly' ? d.monthWeek : undefined })).toBe('object');
    }
  });
});

describe('지난 날 목록 고정', () => {
  it('휴무를 빼고 날짜 · 조별로 그날 할 업무만', () => {
    const days = daysToFreeze([item({ id: 1 }), item({ id: 2, shiftType: 'close', frequency: 'weekly', weekday: 6 })], 'pangyo', '2026-12-11', '2026-12-13');
    expect(days.map((d) => [d.date, d.shiftType, d.items.map((i) => i.id)])).toEqual([
      ['2026-12-11', 'open', [1]],
      ['2026-12-12', 'open', [1]],
      ['2026-12-12', 'close', [2]],
      ['2026-12-13', 'open', [1]],
    ]);
  });
  it('제출하지 않은 날도 고정한 목록으로 집계하고, 고정했는데 목록이 없으면 비운다', () => {
    const now = [item({ id: 1 }), item({ id: 2, label: '나중에 추가' })];
    const runs = [{ id: 7, date: '2026-12-12', submitted: false, snapshot: [item({ id: 1, label: '그때 이름' })] }];
    const out = buildOverview(['2026-12-11', '2026-12-12', '2026-12-15'], { store: 'pangyo', today: '2026-12-15', items: now, runs, checks: [], frozenThrough: '2026-12-14' });
    expect(out[0].items).toBeNull();
    expect(out[1].items?.map((i) => i.label)).toEqual(['그때 이름']);
    expect(out[2].items).toHaveLength(2);
  });
});

describe('알림 시점', () => {
  it('기한 30분 전부터 before, 지나면 missed, 기한이 없으면 안 보낸다', () => {
    expect(alertForToday('19:30', '2026-12-15', '18:50')).toBeNull();
    expect(alertForToday('19:30', '2026-12-15', '19:00')).toBe('before');
    expect(alertForToday('19:30', '2026-12-15', '19:40')).toBe('missed');
    expect(alertForToday(null, '2026-12-15', '23:50')).toBeNull();
  });
  it('어제 미제출은 아침에만', () => {
    expect([isMorning('07:50'), isMorning('08:00'), isMorning('12:00')]).toEqual([false, true, false]);
    expect(alertText('missed', '판교점', null, [{ name: '오픈', done: 3, total: 5 }], true)).toEqual({ title: '판교점 체크리스트 어제 미제출', body: '오픈 2개 남음 (3/5)' });
  });
});

describe('조가 정해졌는가', () => {
  it('근무표에 사람이 있거나 운영진이 넣었을 때만', () => {
    expect(isCrewDecided([], NO_OVERRIDE)).toBe(false);
    expect(isCrewDecided([1], NO_OVERRIDE)).toBe(true);
    expect(isCrewDecided([], { ...NO_OVERRIDE, added: [3] })).toBe(true);
  });
});

// 가짜 DB — 표마다 정해 둔 행을 돌려준다(조건은 eq 만 본다). openRun 이 근무표로 막는지 확인한다.
/* eslint-disable @typescript-eslint/no-explicit-any */
const fakeDb = (tables: Record<string, any[]>) =>
  ({
    from(table: string) {
      const eqs: [string, unknown][] = [];
      const rows = () => (tables[table] ?? []).filter((r) => eqs.every(([k, v]) => !(k in r) || r[k] === v));
      const q: any = new Proxy(
        {},
        {
          get(_t, p: string) {
            if (p === 'then') return (ok: any, no: any) => Promise.resolve({ data: rows(), error: null }).then(ok, no);
            if (p === 'eq') return (k: string, v: unknown) => (eqs.push([k, v]), q);
            if (p === 'maybeSingle' || p === 'single') return () => Promise.resolve({ data: rows()[0] ?? null, error: null });
            if (p === 'upsert') return (row: object) => (eqs.push(...Object.entries(row)), q);
            return () => q;
          },
        },
      );
      return q;
    },
  }) as any;

describe('그날 그 조 사람만 체크한다(openRun)', () => {
  const staff = (id: number, name: string, stores = ['pangyo']) => ({ id, name, home_store: stores[0], stores, joined_on: null, active: true, duty_tag: null, user_id: `u${id}` });
  const work = (id: number, staff_id: number, start_min: number, end_min: number) => ({ id, work_date: '2026-12-15', store: 'pangyo', staff_id, kind: 'plan', start_min, end_min, is_off: false, source: 'app', uncertain: false });
  const tables = (published: boolean): Record<string, any[]> => ({
    schedule_weeks: [{ store: 'pangyo', status: published ? 'published' : 'draft' }],
    schedule_shifts: [work(1, 1, 420, 960), work(2, 2, 600, 1140)],
    schedule_staff: [staff(1, '오픈사람'), staff(2, '마감사람'), staff(3, '양재사람', ['yangjae'])],
    checklist_shifts: [
      { store: 'pangyo', key: 'open', name: '오픈', crew_rule: 'open', sort_order: 0, deleted_at: null },
      { store: 'pangyo', key: 'close', name: '마감', crew_rule: 'close', sort_order: 1, deleted_at: null },
    ],
    checklist_runs: [{ id: 50, store: 'pangyo', work_date: '2026-12-15', shift_type: 'open', submitted_at: null }, { id: 51, store: 'pangyo', work_date: '2026-12-15', shift_type: 'close', submitted_at: null }],
  });
  const actor = (staffId: number | null, o: object = {}) => ({ userId: 'u', name: 'n', editor: false, manageStores: [], deviceStores: [], staffId, staff: staffId ? { active: true, stores: ['pangyo'] } : null, stores: ['pangyo'], ...o }) as any;
  const run = (a: any, shiftType: string, published = true, pickedStaffId: number | null = null) => openRun(fakeDb(tables(published)), a, { store: 'pangyo', date: '2026-12-15', shiftType, pickedStaffId });

  beforeEach(() => void vi.useFakeTimers({ now: new Date('2026-12-15T09:00:00+09:00') }));
  afterEach(() => void vi.useRealTimers());

  it('오픈은 오픈 담당만, 마감은 마감 담당만', async () => {
    expect(await run(actor(1), 'open')).toMatchObject({ runId: 50 });
    expect(await run(actor(2), 'close')).toMatchObject({ runId: 51 });
    expect(await run(actor(2), 'open')).toMatchObject({ status: 403, error: '오늘 오픈 담당만 체크할 수 있습니다.' });
    expect(await run(actor(1), 'close')).toMatchObject({ status: 403 });
  });
  it('다른 지점 사람 · 명부에 없는 사람 · 조에 없는 운영진도 막는다', async () => {
    expect(await run(actor(3), 'open')).toMatchObject({ status: 403 });
    expect(await run(actor(null), 'open')).toMatchObject({ status: 403 });
    expect(await run(actor(2, { editor: true }), 'open')).toMatchObject({ status: 403 });
  });
  it('공용 기기는 이름을 고르면 조와 무관하게 체크한다 — 고르지 않았거나 다른 지점 사람이면 막는다', async () => {
    const tablet = actor(null, { deviceStores: ['pangyo'] });
    expect(await run(tablet, 'open', true, 1)).toMatchObject({ runId: 50 });
    expect(await run(tablet, 'open', true, 2)).toMatchObject({ runId: 50 });
    expect(await run(tablet, 'open', false, 2)).toMatchObject({ runId: 50 }); // 근무표 배포 전
    expect(await run(tablet, 'open', true, 3)).toMatchObject({ status: 403 });
    expect(await run(tablet, 'open', true, null)).toMatchObject({ status: 403 });
  });
  it('오픈도 마감도 아닌 중간 근무자도 오늘 근무에 들어간다 — 배포 전 근무표는 세지 않는다', async () => {
    const withMiddle = (published: boolean) => {
      const t = tables(published);
      t.schedule_shifts.push(work(3, 3, 540, 1020)); // 양재 사람이 판교에 지원 온 중간 근무
      return fakeDb(t);
    };
    expect(Array.from((await loadCrews(withMiddle(true), '2026-12-15')).onDuty('pangyo')).sort()).toEqual([1, 2, 3]);
    expect((await loadCrews(withMiddle(false), '2026-12-15')).onDuty('pangyo').size).toBe(0);
  });
  it('다른 지점의 공용 기기로는 체크할 수 없다', async () => {
    expect(await run(actor(null, { deviceStores: ['yangjae'] }), 'open', true, 1)).toMatchObject({ status: 403 });
  });
  it('시험 체크 명단에 든 지점은 조 · 기한 · 지난 날을 따지지 않는다 — 다른 지점 · 앞날 · 제출한 장은 그대로 막는다', async () => {
    const tester = actor(null, { trialStores: ['pangyo'] });
    expect(await run(tester, 'open')).toMatchObject({ runId: 50 });
    expect(await run(tester, 'close')).toMatchObject({ runId: 51 });
    vi.setSystemTime(new Date('2026-12-16T23:50:00+09:00')); // 다음 날 밤 — 지난 날 · 기한 뒤
    expect(await run(tester, 'open')).toMatchObject({ runId: 50 });
    expect(await run(actor(1), 'open')).toMatchObject({ status: 400 });
    vi.setSystemTime(new Date('2026-12-14T09:00:00+09:00')); // 전날 — 앞날은 열지 않는다
    expect(await run(tester, 'open')).toMatchObject({ status: 400 });
    vi.setSystemTime(new Date('2026-12-15T09:00:00+09:00'));
    expect(await run(actor(null, { trialStores: ['yangjae'] }), 'open')).toMatchObject({ status: 403 });
    const t = tables(true);
    t.checklist_runs[0].submitted_at = '2026-12-15T01:00:00Z';
    expect(await openRun(fakeDb(t), tester, { store: 'pangyo', date: '2026-12-15', shiftType: 'open', pickedStaffId: null })).toMatchObject({ status: 409 });
  });
  it('배포 전이면 아무도 담당이 아니고 맡기를 안내한다', async () => {
    const r = await run(actor(1), 'open', false);
    expect(r).toMatchObject({ status: 403 });
    expect((r as { error: string }).error).toContain('맡기');
  });
});
