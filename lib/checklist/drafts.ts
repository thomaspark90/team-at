import { isDueTime } from './logic';
import { insertAtSectionEnd } from './ordering';
import type { ChecklistItem, Frequency, ShiftType } from './types';
import type { StoreId } from '@/lib/types';

// 여러 업무를 한 번에 넣기(순수, 2026-12-15) — 예전 목록 · 다른 조에서 고르기와 여러 줄 붙여넣기가 같은 초안(ItemDraft)을 만든다.
// 화면과 서버가 함께 쓴다: 화면은 미리 보기와 「이미 있음」 표시, 서버는 중복 거르기와 순서.

export interface ItemDraft {
  section: string;
  label: string;
  detail: string;
  frequency: Frequency;
  weekday: number | null;
  monthWeek: number;
  dueTime: string | null;
  photoRequired: boolean;
  part?: string; // 원래 있던 파트 이름 — 넣을 지점에 같은 이름이 있을 때만 따라간다
}

/** 고를 수 있는 목록 한 벌 — 예전 목록의 한 조, 또는 지금 쓰는 다른 조 */
export interface DraftSource {
  id: string;
  store: StoreId;
  shiftType: ShiftType;
  label: string;
  archived: boolean;
  drafts: ItemDraft[];
}

export const MAX_DRAFTS = 100;

export const toDraft = (i: ChecklistItem, part?: string): ItemDraft => ({
  section: i.section,
  label: i.label,
  detail: i.detail,
  frequency: i.frequency,
  weekday: i.weekday,
  monthWeek: i.monthWeek ?? 1,
  dueTime: i.dueTime ?? null,
  photoRequired: i.photoRequired,
  ...(part ? { part } : {}),
});

type Keyed = Pick<ItemDraft, 'section' | 'label' | 'frequency' | 'weekday'> & { monthWeek?: number };
const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
/** 같은 업무인가 — 카테고리 · 이름 · 반복이 같으면 같은 업무. 시간 · 설명 · 사진은 보지 않는다. */
export const draftKey = (d: Keyed): string =>
  [norm(d.section), norm(d.label), d.frequency, d.frequency === 'daily' ? '' : d.weekday, d.frequency === 'monthly' ? (d.monthWeek ?? 1) : ''].join('|');

/** 이미 있는 업무와 초안끼리의 중복을 뺀다. */
export function splitDuplicates<T extends Keyed>(existing: Keyed[], drafts: T[]): { fresh: T[]; duplicates: T[] } {
  const seen = new Set(existing.map(draftKey));
  const fresh: T[] = [];
  const duplicates: T[] = [];
  for (const d of drafts) {
    const k = draftKey(d);
    if (seen.has(k)) duplicates.push(d);
    else {
      seen.add(k);
      fresh.push(d);
    }
  }
  return { fresh, duplicates };
}

/** 새로 넣은 업무를 각자 카테고리 끝에 붙인 순서. 보관한 업무는 늘 맨 뒤. */
export function mergeOrder(current: ChecklistItem[], added: ChecklistItem[]): ChecklistItem[] {
  const live = added.reduce((list, i) => insertAtSectionEnd(list, i), current.filter((i) => i.active));
  return [...live, ...current.filter((i) => !i.active)];
}

const DOW = '일월화수목금토';
const WEEK_WORDS: Record<string, number> = { 첫: 1, 첫째: 1, 둘째: 2, 셋째: 3, 넷째: 4, 마지막: 5 };

/** 「매주 화」 · 「매월 첫 화」 · 「매일」 → 반복. 아니면 null */
function parseRepeat(text: string): Pick<ItemDraft, 'frequency' | 'weekday' | 'monthWeek'> | null {
  const t = norm(text);
  if (t === '매일') return { frequency: 'daily', weekday: null, monthWeek: 1 };
  const w = t.match(/^매주 ?([일월화수목금토])(?:요일)?$/);
  if (w) return { frequency: 'weekly', weekday: DOW.indexOf(w[1]), monthWeek: 1 };
  const m = t.match(/^매월 ?(첫째|첫|둘째|셋째|넷째|마지막) ?([일월화수목금토])(?:요일)?$/);
  if (m) return { frequency: 'monthly', weekday: DOW.indexOf(m[2]), monthWeek: WEEK_WORDS[m[1]] };
  return null;
}

export interface PasteResult {
  drafts: ItemDraft[];
  problems: { line: number; text: string }[]; // 넣지 못한 줄(줄 번호는 1부터)
}

/**
 * 여러 줄 → 초안.
 *   # 커피 세팅            카테고리(「[커피 세팅]」도 된다). 첫 카테고리 전의 줄은 fallbackSection 으로
 *   07:30 호퍼 체결        시간은 맨 앞, 10분 단위
 *   호퍼 세척 (매주 수)     반복은 괄호로, 안 적으면 매일
 *   바닥 물걸레 (사진)      사진 필수
 *     약품 1스푼, 10분 담그기   들여쓴 줄(또는 「> 」로 시작)은 윗 업무의 하는 방법
 * 글머리표(- · •)와 체크 상자(☐ [ ])는 떼고 읽는다.
 */
export function parsePaste(text: string, fallbackSection: string): PasteResult {
  const out: PasteResult = { drafts: [], problems: [] };
  let section = norm(fallbackSection);
  let last: 'item' | null = null; // 바로 위가 업무일 때만 들여쓴 줄을 설명으로 읽는다
  text.split(/\r?\n/).forEach((raw, n) => {
    let line = norm(raw);
    if (!line) return;
    const prev = out.drafts[out.drafts.length - 1];
    if (prev && last === 'item' && (/^(?:\s{2,}|\t)/.test(raw) || line.startsWith('>'))) {
      prev.detail = `${prev.detail ? `${prev.detail}\n` : ''}${line.replace(/^> ?/, '')}`.slice(0, 1000);
      return;
    }
    last = null;
    const head = line.match(/^#+ ?(.+)$/) ?? line.match(/^\[([^\]]*[^\]\sxX][^\]]*)\]$/);
    if (head) {
      section = norm(head[1]).slice(0, 120);
      return;
    }
    const bad = (why: string) => out.problems.push({ line: n + 1, text: `${norm(raw).slice(0, 40)} — ${why}` });
    line = norm(line.replace(/^(?:[-*•·☐□✓✔]|\[[ xX]?\])\s*/, ''));
    let dueTime: string | null = null;
    const time = line.match(/^(\d{1,2}):(\d{2})(?=\s|$)\s*/);
    if (time) {
      dueTime = `${time[1].padStart(2, '0')}:${time[2]}`;
      if (!isDueTime(dueTime)) return bad('시간은 10분 단위로 적어 주세요');
      line = line.slice(time[0].length);
    }
    let repeat: ReturnType<typeof parseRepeat> = null;
    let photoRequired = false;
    // 끝에 붙은 괄호만 읽는다 — 모르는 말이면 이름의 일부로 둔다
    for (let m = line.match(/\s*\(([^()]*)\)$/); m; m = line.match(/\s*\(([^()]*)\)$/)) {
      const words = m[1].split(',').map(norm);
      const known = words.every((w) => w === '사진' || parseRepeat(w));
      if (!known) break;
      for (const w of words) {
        if (w === '사진') photoRequired = true;
        else repeat = parseRepeat(w);
      }
      line = line.slice(0, line.length - m[0].length);
    }
    const label = norm(line);
    if (!label) return bad('업무 이름이 없습니다');
    if (label.length > 120) return bad('이름이 120자를 넘습니다');
    if (!section) return bad('카테고리가 없습니다. 윗줄에 「# 이름」을 적어 주세요');
    out.drafts.push({ section, label, detail: '', dueTime, photoRequired, ...(repeat ?? { frequency: 'daily', weekday: null, monthWeek: 1 }) });
    last = 'item';
  });
  return out;
}
