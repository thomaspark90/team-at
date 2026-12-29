import { addDays, fmtMd } from '@/lib/teaching/kst';
import { STORES, type StoreId } from '@/lib/types';
import { CREW_KEYS, CREW_LABEL, crewDefsFor, crewRows, crewsOfDay, type CrewKey } from './crews';
import { dayKind } from './hours';
import { fmtMin, fmtSegment } from './time';
import type { Shift, Staff, WeekData } from './types';

// 근무표 이미지(2026-12-29 대표 선택 — 주 W1 · 월 M1) — 단톡방에 올려 폰에서 확대 없이 읽는 그림. 순수 함수.
// 가로 1080px(폰 화면 폭에 꽉 참)에 이름 × 요일 표를 그린다. 월은 같은 표를 주마다 세로로 이어 붙인 한 장이고, 범위는 달력의 1일~말일(다른 달 날짜는 비운다).
// focus(직원 id)를 주면 「내 스케줄」 — 그 사람 줄만 색이 남고 나머지 줄은 배경색 없이 글자 50%(2026-12-29 대표 선택 「둘 다」). 그 사람 줄이 없는 표는 흐리지 않는다.
// 계획만 그린다. 배포하지 않은 주도 그리되 머리에 「배포 전 초안」을 붙인다. 시급 · 합계 시간 · 메모 · 경고 · 연차 외 휴가 사유는 넣지 않는다(직원 모두가 보는 그림).
// 여기서는 그릴 것의 목록(ops)만 만든다 — 캔버스에 칠하는 일은 components/garden/schedule/paintScheduleImage.

export type ImageFill = CrewKey | 'rest' | 'warn';
export type ImageColor = 'fg' | 'muted' | 'faint' | 'red' | 'dim'; // dim = 글자 50%
export type ImageOp =
  | { t: 'rect'; x: number; y: number; w: number; h: number; r: number; fill: ImageFill }
  | { t: 'line'; x1: number; x2: number; y: number; color: 'fg' | 'line' }
  | { t: 'text'; x: number; y: number; text: string; size: number; color: ImageColor; align: 'left' | 'center' | 'right'; bold?: boolean; maxW?: number }; // y = 글자 세로 가운데

export interface ScheduleImage {
  width: number;
  height: number;
  ops: ImageOp[];
  title: string;
  fileName: string;
  draft: boolean; // 배포하지 않은 주가 들어 있다
  focused: boolean; // focus 로 준 사람의 줄이 그림에 있다(강조됨)
  empty: boolean; // 그릴 근무가 없다
}

export const IMAGE_WIDTH = 1080;
const PAD = 30;
const NAME_W = 152;
const COL_W = 124;
const ROW_H = 96;
const HEAD_H = 96;
const COUNT_H = 72;
const DOW = ['월', '화', '수', '목', '금', '토', '일'];

interface Cell {
  lines: string[];
  fill: ImageFill;
  work: boolean;
}

/** 한 주의 칸 — 계획 근무는 시각과 조 색, 승인된 연차는 「연차」, 그 밖의 휴가는 사유 없이 「휴무」. */
function weekCells(week: WeekData, store: StoreId, days: string[]) {
  const plan = week.shifts.filter((s) => s.kind === 'plan' && s.store === store);
  const timed = plan.filter((s): s is Shift & { start: number; end: number } => !s.isOff && s.start != null && s.end != null);
  const nameOf = (id: number) => week.staff.find((p) => p.id === id)?.name ?? '';
  const cells = new Map<string, Cell>();
  for (const d of days) {
    const day = timed.filter((s) => s.date === d);
    for (const g of crewRows(crewsOfDay(day, nameOf, undefined, crewDefsFor(store, d)))) {
      for (const p of g.people) {
        const segs = [...p.segments].sort((a, b) => a.start - b.start);
        // 30분 단위 시각('7:30–14:30')은 한 줄에 넣으면 글자가 너무 작아져 출근 · 퇴근 두 줄로 나눈다
        const one = segs.length === 1 && fmtSegment(segs[0]).length > 5;
        cells.set(`${p.id}|${d}`, { lines: one ? [`${fmtMin(segs[0].start)}–`, fmtMin(segs[0].end)] : segs.slice(0, 2).map(fmtSegment), fill: g.key, work: true });
      }
    }
  }
  for (const l of week.leaves ?? []) {
    const key = `${l.staffId}|${l.date}`;
    if (l.pending || cells.has(key) || !days.includes(l.date)) continue;
    if (l.type === 'annual') cells.set(key, { lines: ['연차'], fill: 'rest', work: false });
    else if (l.type === 'sick' || l.type === 'off' || l.type === 'sub_off') cells.set(key, { lines: ['휴무'], fill: 'rest', work: false });
  }
  const rows: Staff[] = week.staff.filter((p) => days.some((d) => cells.get(`${p.id}|${d}`)?.work));
  return { cells, rows };
}

/** 표 한 장을 y 부터 그리고 높이를 돌려준다. days 에 없는 요일(다른 달)은 비운다. */
function drawTable(ops: ImageOp[], y: number, week: WeekData, store: StoreId, days: string[], ctx: Ctx): number {
  const { cells, rows } = weekCells(week, store, days);
  const { used } = ctx;
  const me = rows.find((p) => p.id === ctx.focus);
  if (me) ctx.focusName = me.name;
  const colX = (i: number) => PAD + NAME_W + COL_W * i;
  week.days.forEach((d, i) => {
    if (!days.includes(d)) return;
    const color = dayKind(d) ? 'red' : 'muted';
    ops.push({ t: 'text', x: colX(i) + COL_W / 2, y: y + 20, text: DOW[i], size: 33, color, align: 'center' });
    ops.push({ t: 'text', x: colX(i) + COL_W / 2, y: y + 62, text: String(Number(d.slice(8))), size: 42, color: color === 'red' ? 'red' : 'fg', align: 'center' });
  });
  y += HEAD_H;
  ops.push({ t: 'line', x1: PAD, x2: IMAGE_WIDTH - PAD, y, color: 'fg' });
  rows.forEach((p, r) => {
    if (r > 0) ops.push({ t: 'line', x1: PAD, x2: IMAGE_WIDTH - PAD, y, color: 'line' });
    const dim = !!me && p.id !== me.id;
    ops.push({ t: 'text', x: PAD + 6, y: y + ROW_H / 2, text: p.name, size: 42, color: dim ? 'dim' : 'fg', align: 'left', bold: !!me && !dim, maxW: NAME_W - 14 });
    week.days.forEach((d, i) => {
      if (!days.includes(d)) return;
      const c = cells.get(`${p.id}|${d}`);
      const cx = colX(i) + COL_W / 2;
      if (!c) return ops.push({ t: 'text', x: cx, y: y + ROW_H / 2, text: '·', size: 37, color: 'faint', align: 'center' });
      if (c.fill !== 'rest' && c.fill !== 'warn') used.add(c.fill);
      if (!dim) ops.push({ t: 'rect', x: colX(i) + 3, y: y + 12, w: COL_W - 6, h: ROW_H - 24, r: 12, fill: c.fill });
      const size = c.work ? (c.lines.length > 1 ? 30 : 37) : 33;
      c.lines.forEach((text, k) =>
        ops.push({ t: 'text', x: cx, y: y + ROW_H / 2 + (c.lines.length > 1 ? (k ? 16 : -16) : 0), text, size, color: dim ? 'dim' : c.work ? 'fg' : 'muted', align: 'center', maxW: COL_W - 16 }),
      );
    });
    y += ROW_H;
  });
  ops.push({ t: 'line', x1: PAD, x2: IMAGE_WIDTH - PAD, y, color: 'fg' });
  week.days.forEach((d, i) => {
    if (!days.includes(d)) return;
    const n = rows.filter((p) => cells.get(`${p.id}|${d}`)?.work).length;
    ops.push({ t: 'text', x: colX(i) + COL_W / 2, y: y + COUNT_H / 2, text: n ? `${n}명` : '', size: 33, color: 'muted', align: 'center' });
  });
  return HEAD_H + ROW_H * rows.length + COUNT_H;
}

const hasWork = (week: WeekData, store: StoreId, days: string[]) => weekCells(week, store, days).rows.length > 0;

interface Ctx {
  used: Set<CrewKey>; // 그림에 나온 조(범례)
  focus: number | null;
  focusName: string | null; // 강조된 사람 이름 — 줄이 있을 때만 채워진다
}

/** 머리(제목 · 기간 · 조 범례 · 초안 표시 · 강조한 사람)와 꼬리(만든 시각)를 붙여 한 장으로. body 는 y 를 받아 그리고 높이를 돌려준다. */
function compose(head: string, range: string, file: string, draft: boolean, stamp: string, focus: number | null, body: (ops: ImageOp[], y: number, ctx: Ctx) => number): ScheduleImage {
  const ops: ImageOp[] = [];
  const ctx: Ctx = { used: new Set<CrewKey>(), focus, focusName: null };
  const { used } = ctx;
  // 제목은 왼쪽, 기간은 같은 줄 오른쪽 끝(2026-12-29)
  ops.push({ t: 'text', x: PAD + 6, y: 84, text: head, size: 60, color: 'fg', align: 'left', bold: true, maxW: 520 });
  ops.push({ t: 'text', x: IMAGE_WIDTH - PAD - 6, y: 88, text: range, size: 39, color: 'muted', align: 'right' });
  const top = 204;
  const h = body(ops, top, ctx);
  // 범례 — 그림에 나온 조만. 폭은 글자 수로 어림한다(한글 한 자 ≈ 글자 크기)
  let x = PAD + 6;
  for (const k of CREW_KEYS.filter((c) => used.has(c))) {
    ops.push({ t: 'rect', x, y: 137, w: 42, h: 26, r: 13, fill: k });
    ops.push({ t: 'text', x: x + 54, y: 150, text: CREW_LABEL[k], size: 36, color: 'muted', align: 'left' });
    x += 54 + CREW_LABEL[k].length * 36 + 30;
  }
  if (draft) {
    ops.push({ t: 'rect', x, y: 126, w: 236, h: 48, r: 14, fill: 'warn' });
    ops.push({ t: 'text', x: x + 118, y: 150, text: '배포 전 초안', size: 36, color: 'fg', align: 'center' });
  }
  if (ctx.focusName) ops.push({ t: 'text', x: IMAGE_WIDTH - PAD - 6, y: 150, text: `${ctx.focusName} 님 근무`, size: 33, color: 'fg', align: 'right' });
  const foot = top + h + 36;
  ops.push({ t: 'text', x: PAD + 6, y: foot + 20, text: '가든서비스', size: 33, color: 'muted', align: 'left' });
  ops.push({ t: 'text', x: IMAGE_WIDTH - PAD - 6, y: foot + 20, text: stamp, size: 33, color: 'muted', align: 'right' });
  const fileName = `${file}${ctx.focusName ? `_${ctx.focusName.replace(/[\\/:*?"<>|\s]+/g, '')}` : ''}.png`;
  return { width: IMAGE_WIDTH, height: foot + 40 + 48, ops, title: `${head} · ${range}`, fileName, draft, focused: !!ctx.focusName, empty: h === 0 };
}

const storeShort = (store: StoreId) => STORES.find((s) => s.id === store)?.short ?? store;

/** 주 이미지 — stamp 는 꼬리에 적을 만든 시각('12/29 16:40 기준'), focus 는 강조할 직원 id(「내 스케줄」). */
export function weekImage(week: WeekData, store: StoreId, stamp: string, focus: number | null = null): ScheduleImage {
  const work = hasWork(week, store, week.days);
  const range = `${fmtMd(week.weekStart)}–${fmtMd(addDays(week.weekStart, 6))}`;
  return compose(`${storeShort(store)} 근무표`, range, `가든서비스_${storeShort(store)}_근무표_${week.weekStart}`, work && !week.published, stamp, focus, (ops, y, ctx) => (work ? drawTable(ops, y, week, store, week.days, ctx) : 0));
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
export function monthImages(weeks: WeekData[], store: StoreId, month: string, stamp: string, focus: number | null = null): ScheduleImage[] {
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
      (ops, y, ctx) => drawTable(ops, y, p.week, store, p.days, ctx),
    ),
  );
}
