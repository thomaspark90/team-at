import { isDueTime } from './logic';

// 업무 입력값 검사 — 한 건 저장(items)과 여러 건 저장(items/bulk)이 함께 쓴다.

export const DETAIL_MAX = 1000; // 하는 방법 — 여러 줄(2026-12-15)

/** 입력값 → DB 컬럼. 준 필드만 바꾼다. 오류면 문구(string). */
export function toColumns(b: Record<string, unknown>): Record<string, unknown> | string {
  const out: Record<string, unknown> = {};
  for (const [key, col] of [['section', 'section'], ['label', 'label']] as const) {
    if (key in b) {
      const v = typeof b[key] === 'string' ? (b[key] as string).trim() : '';
      if (!v) return key === 'label' ? '업무를 적어주세요.' : '카테고리를 적어주세요.';
      out[col] = v.slice(0, 120);
    }
  }
  if ('detail' in b) out.detail = typeof b.detail === 'string' ? b.detail.trim().slice(0, DETAIL_MAX) : '';
  if ('photoRequired' in b) out.photo_required = b.photoRequired === true;
  // 하는 시각 — 10분 단위, 빈 값이면 지운다
  if ('dueTime' in b) {
    if (b.dueTime == null || b.dueTime === '') out.due_time = null;
    else if (isDueTime(b.dueTime)) out.due_time = b.dueTime;
    else return '시간은 10분 단위로 골라 주세요.';
  }
  if ('active' in b) out.active = b.active === true;
  if (b.deleted === false) {
    out.deleted_at = null;
    out.deleted_by_name = null;
  }
  if ('sortOrder' in b) {
    if (!Number.isInteger(b.sortOrder)) return '순서가 올바르지 않습니다.';
    out.sort_order = b.sortOrder;
  }
  if ('frequency' in b) {
    const f = b.frequency;
    if (f === 'daily') {
      out.frequency = 'daily';
      out.weekday = null;
    } else if (f === 'weekly' || f === 'monthly') {
      const d = b.weekday;
      if (!Number.isInteger(d) || (d as number) < 0 || (d as number) > 6) return '요일을 골라주세요.';
      out.frequency = f;
      out.weekday = d;
      // 매월 몇째 주(1~4, 5=마지막) — 안 보내면 그대로 둔다(새 행은 DB 기본값 1)
      if (f === 'monthly' && 'monthWeek' in b) {
        const w = b.monthWeek;
        if (!Number.isInteger(w) || (w as number) < 1 || (w as number) > 5) return '몇째 주인지 골라주세요.';
        out.month_week = w;
      }
    } else return '주기가 올바르지 않습니다.';
  }
  return out;
}
