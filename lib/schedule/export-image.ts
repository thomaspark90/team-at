import { addDays, fmtMd } from '@/lib/teaching/kst';
import { STORES, type StoreId } from '@/lib/types';
import { CREW_KEYS, CREW_LABEL, crewDefsFor, crewRows, crewsOfDay, type CrewKey } from './crews';
import { dayKind } from './hours';
import { fmtSegment } from './time';
import type { Shift, WeekData } from './types';

// 근무표 이미지 — 단톡방에 올려 폰에서 확대 없이 읽는 그림. 순수 함수. 가로 1080px(폰 화면 폭에 꽉 참).
// 모양(2026-12-30 대표 선택 · 시안 5-1안 「요일별 명단 · 머리줄」): 요일을 가로로 놓고, 조마다 머리줄 한 줄(O 오픈 7–16) 아래 그날 그 조의 이름을 세로로 적는다.
//   이름 × 요일 표는 칸마다 시각이 있어 피로하다는 지시로 바꿨다(2026-12-29 W1 · M1 → 12-30).
// 크기 · 간격(같은 날 대표 선택 · 시안 2안 「작게 · 여백」): 이름 34px · 줄 높이는 하나(62px — 시각이 붙은 사람도 같은 줄 안에), 조 사이는 선 대신 여백, 요일 · 날짜는 한 줄, 「배포 전 초안」은 색 상자 대신 글자.
// 조 묶음은 시각으로 정한다(같은 날 대표 선택): 7–16 = O · 10–19 = M · 13–22 = C — 요일 · 지점과 상관없이. 그 밖의 시각(7–14 · 30분 단위 · 나눠 일한 날)은 그날의 조 묶음에 넣고 이름 아래에 시각을 작게 적는다.
// 파트타임은 따로 묶지 않고 이름 옆 회색 「PT」(같은 날 대표 결정 — 일 · 주 · 월 보기와 같은 표기). 휴가인 사람(week.away)은 맨 아래 「휴가」 묶음에 회색 이름 — 종류는 적지 않는다.
// 모양은 둘 중에 고른다(2026-12-30 대표 지시 — 공유하기 창의 「모양」): 'list' = 위의 요일별 명단(기본), 'grid' = 이름 × 요일 표(시안 3안 「동그라미」 — 이름이 왼쪽에 한 줄씩, 칸에는 조 색 동그라미 안에 O · M · C).
//   표에서도 표기는 같다 — 파트타임은 이름 옆 「PT」, 휴가인 날은 회색 「휴가」, 묶음의 시각과 다른 날만 동그라미 대신 시각을 적은 알약.
// 월은 주마다 한 장(monthImages). 범위는 달력의 1일~말일(다른 달 날짜는 비운다).
// focus(직원 id)를 주면 「내 스케줄」 — 그 사람 이름만 진하고 나머지는 글자 50%. 그 사람이 없는 그림은 흐리지 않는다.
// 계획만 그린다. 배포하지 않은 주도 그리되 머리에 「배포 전 초안」을 붙인다. 시급 · 합계 시간 · 메모 · 경고 · 휴가 종류는 넣지 않는다(직원 모두가 보는 그림).
// 여기서는 그릴 것의 목록(ops)만 만든다 — 캔버스에 칠하는 일은 components/garden/schedule/paintScheduleImage.

export type ImageFill = CrewKey | 'rest' | 'warn';
export type ImageColor = 'fg' | 'muted' | 'faint' | 'red' | 'dim' | 'warn'; // dim = 글자 50%, warn = 「배포 전 초안」
export type ImageLayout = 'list' | 'grid';
export type ImageOp =
  | { t: 'rect'; x: number; y: number; w: number; h: number; r: number; fill: ImageFill; deep?: boolean } // deep = 조 색의 진한 쪽(작은 점)
  | { t: 'line'; x1: number; x2: number; y: number; color: 'fg' | 'line' }
  | { t: 'text'; x: number; y: number; text: string; size: number; color: ImageColor; align: 'left' | 'center' | 'right'; bold?: boolean; maxW?: number }; // y = 글자 세로 가운데

export interface ScheduleImage {
  width: number;
  height: number;
  ops: ImageOp[];
  title: string;
  fileName: string;
  draft: boolean; // 배포하지 않은 주가 들어 있다
  focused: boolean; // focus 로 준 사람이 그림에 있다(강조됨)
  empty: boolean; // 그릴 근무가 없다
}

export const IMAGE_WIDTH = 1080;
const PAD = 30;
const COL_W = (IMAGE_WIDTH - PAD * 2) / 7;
const HEAD_H = 76; // 요일 · 날짜 한 줄
const SEC_H = 68; // 조 머리줄
const SEC_GAP = 26; // 조 사이 여백(선 없음)
const ROW_H = 62; // 이름 한 줄 — 시각이 붙어도 같은 높이
const SEC_PAD = 8;
const COUNT_H = 68;
const NAME_SIZE = 34;
const NAME_PAD = 28; // 칸 안 좌우 여백 합
const PT_SIZE = 18;
// 이름 × 요일 표(layout 'grid')
const GRID_NAME_W = 176; // 왼쪽 이름 칸
const GRID_COL_W = (IMAGE_WIDTH - PAD * 2 - GRID_NAME_W) / 7;
const GRID_LEGEND_H = 66; // O 7–16 · M 10–19 · C 13–22
const GRID_ROW_H = 76;
const GRID_DOT = 56; // 동그라미 지름
const DOW = ['월', '화', '수', '목', '금', '토', '일'];
// 조 묶음의 시각 — [출근, 퇴근] 분
const LETTERS: { key: CrewKey; letter: string; start: number; end: number }[] = [
  { key: 'open', letter: 'O', start: 7 * 60, end: 16 * 60 },
  { key: 'middle', letter: 'M', start: 10 * 60, end: 19 * 60 },
  { key: 'close', letter: 'C', start: 13 * 60, end: 22 * 60 },
];
// 글자 폭 어림(Freesentation — 한글 0.745em, 영문 · 숫자 0.6em 안팎). 이름과 「PT」를 한 덩어리로 가운데 놓는 데만 쓴다
const widthOf = (text: string, size: number) => Array.from(text).reduce((w, c) => w + (c.charCodeAt(0) < 0x1100 ? 0.6 : 0.745) * size, 0);

interface Person {
  id: number;
  name: string;
  pt: boolean;
  sub: string; // 묶음의 시각과 다를 때만 — 이름 아래 시각(나눠 일하면 「8–12 · 17–21」)
}
type SectionKey = CrewKey | 'away';
const SECTIONS: SectionKey[] = [...CREW_KEYS, 'away'];

/** 날짜 → 묶음 → 사람. 근무는 계획만, 묶음 안은 그날의 조 순서(출근 → 퇴근 → 이름). 휴가자는 그날 이 지점 근무가 없는 사람만, 이름순. */
function dayLists(week: WeekData, store: StoreId, days: string[]) {
  const plan = week.shifts.filter((s) => s.kind === 'plan' && s.store === store);
  const timed = plan.filter((s): s is Shift & { start: number; end: number } => !s.isOff && s.start != null && s.end != null);
  const staffOf = new Map(week.staff.map((p) => [p.id, p]));
  const nameOf = (id: number) => staffOf.get(id)?.name ?? '';
  const out = new Map<string, Record<SectionKey, Person[]>>();
  for (const d of days) {
    const lists: Record<SectionKey, Person[]> = { open: [], middle: [], close: [], away: [] };
    const working = new Set<number>();
    for (const g of crewRows(crewsOfDay(timed.filter((s) => s.date === d), nameOf, undefined, crewDefsFor(store, d)))) {
      for (const p of g.people) {
        const segs = [...p.segments].sort((a, b) => a.start - b.start);
        const fixed = segs.length === 1 ? LETTERS.find((l) => l.start === segs[0].start && l.end === segs[0].end) : undefined;
        working.add(p.id);
        lists[fixed?.key ?? g.key].push({ id: p.id, name: nameOf(p.id), pt: staffOf.get(p.id)?.employment === 'part_time', sub: fixed ? '' : segs.slice(0, 2).map(fmtSegment).join(' · ') });
      }
    }
    for (const a of week.away ?? []) {
      const p = staffOf.get(a.staffId);
      if (a.date !== d || !p || working.has(p.id) || lists.away.some((x) => x.id === p.id)) continue;
      lists.away.push({ id: p.id, name: p.name, pt: p.employment === 'part_time', sub: '' });
    }
    lists.away.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
    out.set(d, lists);
  }
  return out;
}


/** 요일 · 날짜 한 줄과 그 아래 굵은 선 — 높이를 돌려준다. cx 는 요일 칸의 가운데 */
function drawHead(ops: ImageOp[], y: number, week: WeekData, days: string[], cx: (i: number) => number): number {
  week.days.forEach((d, i) => {
    if (!days.includes(d)) return;
    const color = dayKind(d) ? 'red' : 'muted';
    // 요일(작게) + 날짜를 한 덩어리로 칸 가운데에
    const date = String(Number(d.slice(8)));
    const dowW = widthOf(DOW[i], 30);
    const x = cx(i) - (dowW + 8 + widthOf(date, 36)) / 2;
    ops.push({ t: 'text', x, y: y + HEAD_H / 2, text: DOW[i], size: 30, color, align: 'left' });
    ops.push({ t: 'text', x: x + dowW + 8, y: y + HEAD_H / 2, text: date, size: 36, color: color === 'red' ? 'red' : 'fg', align: 'left' });
  });
  ops.push({ t: 'line', x1: PAD, x2: IMAGE_WIDTH - PAD, y: y + HEAD_H, color: 'fg' });
  return HEAD_H;
}

/** 한 주를 y 부터 그리고 높이를 돌려준다. days 에 없는 요일(다른 달)은 비운다. */
function drawTable(ops: ImageOp[], y: number, week: WeekData, store: StoreId, days: string[], ctx: Ctx): number {
  const lists = dayLists(week, store, days);
  const top = y;
  const of = (d: string, k: SectionKey) => lists.get(d)?.[k] ?? [];
  const working = (d: string) => CREW_KEYS.flatMap((k) => of(d, k));
  const me = days.flatMap(working).find((p) => p.id === ctx.focus);
  if (me) ctx.focusName = me.name;
  const cx = (i: number) => PAD + COL_W * i + COL_W / 2;
  y += drawHead(ops, y, week, days, cx);
  let first = true;
  for (const k of SECTIONS) {
    const rows = Math.max(...days.map((d) => of(d, k).length));
    if (!rows) continue;
    if (!first) y += SEC_GAP;
    first = false;
    const hy = y + SEC_H / 2 + 4;
    const def = LETTERS.find((l) => l.key === k);
    if (def) {
      ops.push({ t: 'rect', x: PAD + 6, y: hy - 5, w: 10, h: 10, r: 5, fill: def.key, deep: true });
      ops.push({ t: 'text', x: PAD + 26, y: hy, text: def.letter, size: 30, color: 'fg', align: 'left', bold: true });
      ops.push({ t: 'text', x: PAD + 61, y: hy, text: `${CREW_LABEL[def.key]} ${fmtSegment(def)}`, size: 30, color: 'muted', align: 'left' });
    } else ops.push({ t: 'text', x: PAD + 6, y: hy, text: '휴가', size: 30, color: 'muted', align: 'left' });
    y += SEC_H;
    week.days.forEach((d, i) => {
      if (!days.includes(d)) return;
      of(d, k).forEach((p, n) => {
        const mine = !!me && p.id === me.id;
        const color: ImageColor = me && !mine ? 'dim' : k === 'away' ? 'muted' : 'fg';
        const py = y + ROW_H * n;
        const yc = py + 21;
        if (p.pt) {
          // 이름 + 「PT」를 한 덩어리로 칸 가운데에
          const maxW = COL_W - NAME_PAD - widthOf('PT', PT_SIZE) - 5;
          const nameW = Math.min(widthOf(p.name, NAME_SIZE), maxW);
          const x = cx(i) - (nameW + 5 + widthOf('PT', PT_SIZE)) / 2;
          ops.push({ t: 'text', x, y: yc, text: p.name, size: NAME_SIZE, color, align: 'left', bold: mine, maxW });
          ops.push({ t: 'text', x: x + nameW + 5, y: yc + 2, text: 'PT', size: PT_SIZE, color: 'dim', align: 'left' });
        } else ops.push({ t: 'text', x: cx(i), y: yc, text: p.name, size: NAME_SIZE, color, align: 'center', bold: mine, maxW: COL_W - NAME_PAD });
        if (p.sub) ops.push({ t: 'text', x: cx(i), y: py + 49, text: p.sub, size: 20, color: color === 'fg' ? 'muted' : color, align: 'center', maxW: COL_W - 10 });
      });
    });
    y += ROW_H * rows + SEC_PAD;
  }
  ops.push({ t: 'line', x1: PAD, x2: IMAGE_WIDTH - PAD, y, color: 'fg' });
  week.days.forEach((d, i) => {
    if (!days.includes(d)) return;
    const n = working(d).length;
    ops.push({ t: 'text', x: cx(i), y: y + COUNT_H / 2, text: n ? `${n}명` : '', size: 30, color: 'muted', align: 'center' });
  });
  return y + COUNT_H - top;
}

/** 한 주를 이름 × 요일 표로(layout 'grid') — 사람마다 한 줄, 칸에는 조 색 동그라미 안에 O · M · C. 줄은 그 주에 가장 많이 선 조(오픈 → 미들 → 마감) → 이름 순, 휴가만 있는 사람은 맨 아래. */
function drawGrid(ops: ImageOp[], y: number, week: WeekData, store: StoreId, days: string[], ctx: Ctx): number {
  const lists = dayLists(week, store, days);
  const top = y;
  const people = new Map<number, { id: number; name: string; pt: boolean; cells: Map<string, { k: SectionKey; sub: string }> }>();
  for (const d of days)
    for (const k of SECTIONS)
      for (const p of lists.get(d)?.[k] ?? []) {
        const row = people.get(p.id) ?? { id: p.id, name: p.name, pt: p.pt, cells: new Map() };
        row.cells.set(d, { k, sub: p.sub });
        people.set(p.id, row);
      }
  const countOf = (r: { cells: Map<string, { k: SectionKey }> }, k: SectionKey) => Array.from(r.cells.values()).filter((c) => c.k === k).length;
  const rank = (r: { cells: Map<string, { k: SectionKey }> }) => {
    const n = CREW_KEYS.map((k) => countOf(r, k));
    const max = Math.max(...n);
    return max === 0 ? CREW_KEYS.length : n.indexOf(max);
  };
  const rows = Array.from(people.values()).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'ko'));
  const me = rows.find((r) => r.id === ctx.focus && rank(r) < CREW_KEYS.length);
  if (me) ctx.focusName = me.name;
  const cx = (i: number) => PAD + GRID_NAME_W + GRID_COL_W * (i + 0.5);
  // 범례 — 동그라미 + 시각
  let lx = PAD + 6;
  for (const l of LETTERS) {
    const time = fmtSegment(l);
    ops.push({ t: 'rect', x: lx, y: y + 6, w: 40, h: 40, r: 20, fill: l.key });
    ops.push({ t: 'text', x: lx + 20, y: y + 27, text: l.letter, size: 26, color: 'fg', align: 'center', bold: true });
    ops.push({ t: 'text', x: lx + 50, y: y + 27, text: time, size: 28, color: 'muted', align: 'left' });
    lx += 50 + widthOf(time, 28) + 30;
  }
  y += GRID_LEGEND_H;
  y += drawHead(ops, y, week, days, cx);
  rows.forEach((r, n) => {
    if (n > 0) ops.push({ t: 'line', x1: PAD, x2: IMAGE_WIDTH - PAD, y, color: 'line' });
    const mine = !!me && r.id === me.id;
    const color: ImageColor = me && !mine ? 'dim' : 'fg';
    const yc = y + GRID_ROW_H / 2;
    const ptW = r.pt ? widthOf('PT', PT_SIZE) + 5 : 0;
    const maxW = GRID_NAME_W - 16 - ptW;
    ops.push({ t: 'text', x: PAD + 6, y: yc, text: r.name, size: NAME_SIZE, color, align: 'left', bold: mine, maxW });
    if (r.pt) ops.push({ t: 'text', x: PAD + 6 + Math.min(widthOf(r.name, NAME_SIZE), maxW) + 5, y: yc + 2, text: 'PT', size: PT_SIZE, color: 'dim', align: 'left' });
    week.days.forEach((d, i) => {
      const c = r.cells.get(d);
      if (!c) return;
      const def = LETTERS.find((l) => l.key === c.k);
      if (!def) ops.push({ t: 'text', x: cx(i), y: yc, text: '휴가', size: 24, color: me && !mine ? 'dim' : 'muted', align: 'center' });
      else if (c.sub) {
        // 묶음의 시각과 다른 날 — 동그라미 대신 시각을 적은 알약
        ops.push({ t: 'rect', x: cx(i) - GRID_COL_W / 2 + 5, y: yc - 26, w: GRID_COL_W - 10, h: 52, r: 26, fill: def.key });
        ops.push({ t: 'text', x: cx(i), y: yc, text: c.sub, size: 22, color, align: 'center', maxW: GRID_COL_W - 26 });
      } else {
        ops.push({ t: 'rect', x: cx(i) - GRID_DOT / 2, y: yc - GRID_DOT / 2, w: GRID_DOT, h: GRID_DOT, r: GRID_DOT / 2, fill: def.key });
        ops.push({ t: 'text', x: cx(i), y: yc + 1, text: def.letter, size: 32, color, align: 'center', bold: mine });
      }
    });
    y += GRID_ROW_H;
  });
  ops.push({ t: 'line', x1: PAD, x2: IMAGE_WIDTH - PAD, y, color: 'fg' });
  week.days.forEach((d, i) => {
    if (!days.includes(d)) return;
    const n = rows.filter((r) => CREW_KEYS.some((k) => r.cells.get(d)?.k === k)).length;
    ops.push({ t: 'text', x: cx(i), y: y + COUNT_H / 2, text: n ? `${n}명` : '', size: 30, color: 'muted', align: 'center' });
  });
  return y + COUNT_H - top;
}
const drawOf = (layout: ImageLayout) => (layout === 'grid' ? drawGrid : drawTable);

const hasWork = (week: WeekData, store: StoreId, days: string[]) => Array.from(dayLists(week, store, days).values()).some((l) => CREW_KEYS.some((k) => l[k].length > 0));

interface Ctx {
  focus: number | null;
  focusName: string | null; // 강조된 사람 이름 — 그림에 있을 때만 채워진다
}

/** 머리(제목 · 기간 · 초안 표시 · 강조한 사람)와 꼬리(만든 시각)를 붙여 한 장으로. body 는 y 를 받아 그리고 높이를 돌려준다. */
function compose(head: string, range: string, file: string, draft: boolean, stamp: string, focus: number | null, body: (ops: ImageOp[], y: number, ctx: Ctx) => number): ScheduleImage {
  const ops: ImageOp[] = [];
  // 강조한 사람이 그림에 있는지는 그려 봐야 알 수 있어 먼저 한 번 헛그린다 — 둘째 줄(초안 · 강조)이 없으면 그만큼 표를 올린다
  const probe: Ctx = { focus, focusName: null };
  body([], 0, probe);
  const ctx: Ctx = { focus, focusName: null };
  // 제목은 왼쪽, 기간은 같은 줄 오른쪽 끝(2026-12-29)
  ops.push({ t: 'text', x: PAD + 6, y: 80, text: head, size: 52, color: 'fg', align: 'left', bold: true, maxW: 560 });
  ops.push({ t: 'text', x: IMAGE_WIDTH - PAD - 6, y: 84, text: range, size: 30, color: 'muted', align: 'right' });
  const second = draft || !!probe.focusName;
  const top = second ? 170 : 118;
  const h = body(ops, top, ctx);
  if (draft) ops.push({ t: 'text', x: PAD + 6, y: 138, text: '배포 전 초안', size: 24, color: 'warn', align: 'left' });
  if (ctx.focusName) ops.push({ t: 'text', x: IMAGE_WIDTH - PAD - 6, y: 138, text: `${ctx.focusName} 님 근무`, size: 26, color: 'fg', align: 'right' });
  const foot = top + h + 30;
  ops.push({ t: 'text', x: PAD + 6, y: foot + 20, text: '가든서비스', size: 30, color: 'muted', align: 'left' });
  ops.push({ t: 'text', x: IMAGE_WIDTH - PAD - 6, y: foot + 20, text: stamp, size: 30, color: 'muted', align: 'right' });
  const fileName = `${file}${ctx.focusName ? `_${ctx.focusName.replace(/[\\/:*?"<>|\s]+/g, '')}` : ''}.png`;
  return { width: IMAGE_WIDTH, height: foot + 40 + 48, ops, title: `${head} · ${range}`, fileName, draft, focused: !!ctx.focusName, empty: h === 0 };
}

const storeShort = (store: StoreId) => STORES.find((s) => s.id === store)?.short ?? store;

/** 주 이미지 — stamp 는 꼬리에 적을 만든 시각('12/29 16:40 기준'), focus 는 강조할 직원 id(「내 스케줄」). */
export function weekImage(week: WeekData, store: StoreId, stamp: string, focus: number | null = null, layout: ImageLayout = 'list'): ScheduleImage {
  const work = hasWork(week, store, week.days);
  const range = `${fmtMd(week.weekStart)}–${fmtMd(addDays(week.weekStart, 6))}`;
  return compose(`${storeShort(store)} 근무표`, range, `가든서비스_${storeShort(store)}_근무표_${week.weekStart}`, work && !week.published, stamp, focus, (ops, y, ctx) => (work ? drawOf(layout)(ops, y, week, store, week.days, ctx) : 0));
}

/** 월 이미지 — month 'YYYY-MM', weeks 는 그 달이 걸치는 주(lib/schedule/month monthWeeks). 근무가 없는 주는 건너뛴다. */
export function monthImage(weeks: WeekData[], store: StoreId, month: string, stamp: string, focus: number | null = null): ScheduleImage {
  const parts = weeks.map((w) => ({ week: w, days: w.days.filter((d) => d.startsWith(month)) })).filter((p) => p.days.length > 0 && hasWork(p.week, store, p.days));
  const range = `${Number(month.slice(0, 4))}년 ${Number(month.slice(5, 7))}월`;
  return compose(`${storeShort(store)} 근무표`, range, `가든서비스_${storeShort(store)}_근무표_${month}`, parts.some((p) => !p.week.published), stamp, focus, (ops, top, ctx) => {
    let y = top;
    parts.forEach((p, i) => {
      if (i > 0) y += 54;
      ops.push({ t: 'text', x: PAD + 6, y: y + 24, text: `${fmtMd(p.days[0])}–${fmtMd(p.days[p.days.length - 1])}`, size: 39, color: 'fg', align: 'left' });
      y += 66;
      y += drawTable(ops, y, p.week, store, p.days, ctx);
    });
    return y - top;
  });
}

/**
 * 월 이미지를 주마다 한 장씩(2026-12-29 대표 지시 — 카카오톡에서 흐리게 보임).
 * 한 달을 한 장으로 이으면 세로가 1만 px 를 넘는데, 카카오톡은 긴 변을 기준으로 줄여 보내서 가로가 200px 안팎으로 뭉개진다.
 * 주마다 나누면 한 장이 가로 1 : 세로 2 안쪽이라 줄여도 글자가 남는다. 근무가 없는 주는 건너뛴다.
 */
export function monthImages(weeks: WeekData[], store: StoreId, month: string, stamp: string, focus: number | null = null, layout: ImageLayout = 'list'): ScheduleImage[] {
  const parts = weeks.map((w) => ({ week: w, days: w.days.filter((d) => d.startsWith(month)) })).filter((p) => p.days.length > 0 && hasWork(p.week, store, p.days));
  const m = `${Number(month.slice(5, 7))}월`;
  return parts.map((p, i) =>
    compose(
      `${storeShort(store)} 근무표`,
      `${m} ${i + 1}/${parts.length} · ${fmtMd(p.days[0])}–${fmtMd(p.days[p.days.length - 1])}`,
      `가든서비스_${storeShort(store)}_근무표_${month}_${i + 1}`,
      !p.week.published,
      stamp,
      focus,
      (ops, y, ctx) => drawOf(layout)(ops, y, p.week, store, p.days, ctx),
    ),
  );
}
