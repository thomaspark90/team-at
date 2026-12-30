import type { Segment } from '../types';
import { STEP_MIN } from '../time';

// 월별 근무표 시트(지점별 구글 시트의 'YY년M월' 탭) 해석 — 순수 함수.
// 표 모양: 1행 = 직원명 | 1(금) | 2(토) …, 사람마다 한 줄에 근무 코드(O · M · C · OFF · AL · 다른 지점 이름).
// 사람 줄 아래 이름 없는 줄 = 특이사항('*홍원식님 07-14시 근무' → 그 날 그 사람의 시간만 바꾼다).
// 아래쪽 '코드' 표가 코드별 시간의 정본(O | 오픈 | 07:00-16:00) — 운영진이 시트에서 고치면 그대로 따른다.

export type SheetCell =
  | { kind: 'work'; segments: Segment[] }
  | { kind: 'none' } // 빈 칸 · 휴무 · 다른 지점 근무 — 이 지점 계획 없음
  | { kind: 'leave' } // 연차
  | { kind: 'keep' }; // 해석 못함 — 앱의 기존 값을 건드리지 않는다

export interface SheetStaffRow {
  name: string;
  cells: Record<string, SheetCell>; // 날짜(YYYY-MM-DD) → 칸
}

export interface ParsedTab {
  month: string; // YYYY-MM
  days: string[];
  staff: SheetStaffRow[];
  overrides: string[]; // 적용한 특이사항(보고용)
  problems: string[]; // 사람이 확인할 것
  fatal: string | null; // 있으면 이 탭은 통째로 반영하지 않는다
}

const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const OTHER_STORE_WORDS = ['판교', '판교점', '양재', '양재천', '양재천점'];
const pad = (n: number) => String(n).padStart(2, '0');

/**
 * '27년1월' · '2027년 01월' → '2027-01'. 월 탭이 아니면 null.
 * 이름이 딱 그 모양인 탭만 읽는다(2026-12-30 대표 결정) — '27년1월(공유용)'처럼 뒤에 글자가 붙은 복사본 탭은 건너뛴다.
 * 같은 달로 읽히는 탭이 둘이면 뒤 탭 값이 앞 탭 값을 덮어, 한쪽만 고친 수정이 앱에 반영되지 않는다.
 */
export function monthOfTab(name: string): string | null {
  const m = name.match(/^\s*(\d{2,4})\s*년\s*(\d{1,2})\s*월\s*$/);
  if (!m) return null;
  const y = m[1].length <= 2 ? 2000 + Number(m[1]) : Number(m[1]);
  const mo = Number(m[2]);
  return mo >= 1 && mo <= 12 ? `${y}-${pad(mo)}` : null;
}

/** '07:00-16:00' · '07-14시' · '7~14' → 구간. 형식이 아니면 null, 30분 단위가 아니거나 뒤집혔으면 문구. */
export function parseRange(text: string): Segment | string | null {
  const m = text.match(/^\s*(\d{1,2})(?::(\d{2}))?\s*시?\s*[-~–]\s*(\d{1,2})(?::(\d{2}))?\s*시?\s*(?:근무)?\s*$/);
  if (!m) return null;
  const start = Number(m[1]) * 60 + Number(m[2] ?? 0);
  const end = Number(m[3]) * 60 + Number(m[4] ?? 0);
  if (start >= end || end > 1440) return '종료 시각이 시작보다 늦어야 합니다';
  if (start % STEP_MIN || end % STEP_MIN) return '시간은 30분 단위여야 합니다';
  return { start, end };
}

const NOTE_RE = /\*?\s*([가-힣A-Za-z]{2,})\s+(\d{1,2}(?::\d{2})?\s*시?\s*[-~–]\s*\d{1,2}(?::\d{2})?\s*시?)/g;

export function parseTab(rows: string[][], month: string): ParsedTab {
  const out: ParsedTab = { month, days: [], staff: [], overrides: [], problems: [], fatal: null };
  const cell = (r: number, c: number) => String(rows[r]?.[c] ?? '').trim();
  const fail = (msg: string) => ({ ...out, fatal: msg });

  const head = rows.findIndex((r) => String(r?.[0] ?? '').trim() === '직원명');
  if (head < 0) return fail("'직원명' 머리줄을 찾지 못했습니다");

  // 날짜 칸 — 요일까지 달력과 맞아야 한다(지난 달 탭을 복사해 머리줄을 안 고친 경우를 막는다)
  const [y, mo] = month.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const dayCols: { col: number; date: string }[] = [];
  for (let c = 1; c < (rows[head]?.length ?? 0); c++) {
    const m = cell(head, c).match(/^(\d{1,2})\s*\(\s*([일월화수목금토])\s*\)$/);
    if (!m) continue;
    const d = Number(m[1]);
    if (d < 1 || d > lastDay) return fail(`머리줄 '${cell(head, c)}' — ${mo}월에 없는 날짜입니다`);
    const date = `${month}-${pad(d)}`;
    const dow = DOW[new Date(date + 'T00:00:00Z').getUTCDay()];
    if (dow !== m[2]) return fail(`머리줄 '${cell(head, c)}' — ${y}년 ${mo}월 ${d}일은 ${dow}요일입니다. 탭 이름과 머리줄을 확인하세요`);
    if (dayCols.some((x) => x.date === date)) return fail(`머리줄에 ${d}일이 두 번 있습니다`);
    dayCols.push({ col: c, date });
  }
  if (!dayCols.length) return fail('머리줄에 날짜가 없습니다');
  out.days = dayCols.map((d) => d.date);

  // 코드 표
  const codes = new Map<string, { label: string; segment: Segment | null }>();
  const codeHead = rows.findIndex((r, i) => i > head && String(r?.[0] ?? '').trim() === '코드');
  if (codeHead >= 0) {
    for (let r = codeHead + 1; r < rows.length && cell(r, 0); r++) {
      const code = cell(r, 0).toUpperCase();
      const time = cell(r, 2);
      const range = time ? parseRange(time) : null;
      if (time && (range === null || typeof range === 'string')) {
        out.problems.push(`코드 ${code} 시간 '${time}' — ${typeof range === 'string' ? range : '형식을 읽지 못했습니다'}`);
      }
      codes.set(code, { label: cell(r, 1), segment: range && typeof range !== 'string' ? range : null });
    }
  }

  const end = rows.findIndex((r, i) => i > head && /(인원\s*$|^근무 코드$|^코드$)/.test(String(r?.[0] ?? '').trim()));
  const last = end < 0 ? rows.length : end;

  const unknown = new Set<string>();
  const interpret = (raw: string): SheetCell => {
    if (!raw) return { kind: 'none' };
    if (OTHER_STORE_WORDS.includes(raw)) return { kind: 'none' };
    const code = raw.toUpperCase();
    const def = codes.get(code);
    if (def?.segment) return { kind: 'work', segments: [def.segment] };
    if (code === 'AL' || def?.label.includes('연차')) return { kind: 'leave' };
    if (code === 'OFF' || def?.label.includes('휴무')) return { kind: 'none' };
    const direct = parseRange(raw);
    if (direct && typeof direct !== 'string') return { kind: 'work', segments: [direct] };
    unknown.add(def ? `${raw}(코드 표에 시간 없음)` : raw);
    return { kind: 'keep' };
  };

  const noteCells: { date: string; text: string }[] = [];
  for (let r = head + 1; r < last; r++) {
    const name = cell(r, 0);
    if (!name) {
      for (const d of dayCols) if (cell(r, d.col)) noteCells.push({ date: d.date, text: cell(r, d.col) });
      continue;
    }
    if (out.staff.some((s) => s.name === name)) {
      out.problems.push(`${name} — 이름이 두 줄에 있어 첫 줄만 반영했습니다`);
      continue;
    }
    const cells: Record<string, SheetCell> = {};
    for (const d of dayCols) cells[d.date] = interpret(cell(r, d.col));
    out.staff.push({ name, cells });
  }
  if (!out.staff.length) return fail('직원 줄이 없습니다');
  if (unknown.size) out.problems.push(`모르는 근무 코드: ${Array.from(unknown).join(', ')} — 그 칸은 앱의 기존 값을 그대로 두었습니다`);

  // 특이사항 — 이름 + 시간이 읽히면 그 날 그 사람의 근무 시간을 바꾼다
  for (const n of noteCells) {
    const md = `${Number(n.date.slice(5, 7))}/${Number(n.date.slice(8, 10))}`;
    const matches = Array.from(n.text.matchAll(NOTE_RE));
    if (!matches.length) {
      out.problems.push(`${md} 특이사항 '${n.text}' — 이름과 시간을 읽지 못해 반영하지 않았습니다`);
      continue;
    }
    for (const m of matches) {
      const who = out.staff.find((s) => s.name === m[1]) ?? out.staff.find((s) => s.name === m[1].replace(/님$/, ''));
      const range = parseRange(m[2]);
      if (!who) out.problems.push(`${md} 특이사항 '${n.text}' — 표에 없는 이름입니다`);
      else if (!range || typeof range === 'string') out.problems.push(`${md} 특이사항 '${n.text}' — ${range ?? '시간을 읽지 못했습니다'}`);
      else if (who.cells[n.date].kind !== 'work') out.problems.push(`${md} 특이사항 '${n.text}' — 그 날 ${who.name}님 칸이 근무가 아니라 반영하지 않았습니다`);
      else {
        who.cells[n.date] = { kind: 'work', segments: [range] };
        out.overrides.push(`${md} ${who.name} ${m[2].trim()}`);
      }
    }
  }
  return out;
}
