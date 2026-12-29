import { STORES, type StoreId } from '@/lib/types';
import type { ChecklistShift } from './types';

// 제출 알림 판정 · 문구(순수, 2026-12-15 대표 지시) — 오픈 · 마감 조가 제출되면 보낸다. 보내기는 submit-notify.ts.

/** 알림을 보내는 조 — 오픈 · 마감만. 조 이름은 바꿀 수 있어 이름이 아니라 조의 기준(rule)으로 본다. */
export const alertsOnSubmit = (shift: Pick<ChecklistShift, 'rule'> | undefined): boolean => shift?.rule === 'open' || shift?.rule === 'close';

/** 시험 기간(2026-12-15 대표 지시) — true 인 동안 제출 알림은 대표에게만 간다. 시험이 끝나면 false 로. */
export const SUBMIT_ALERT_TEST: boolean = true;

const SHOWN = 3; // 푸시 한 줄에 이름까지 보여 줄 안 한 업무 수

export function submitAlertText(n: { store: StoreId; shiftName: string; byName: string; total: number; left: string[] }): { title: string; body: string } {
  const storeLabel = STORES.find((s) => s.id === n.store)?.label ?? n.store;
  const head = `${n.total - n.left.length}/${n.total} · ${n.byName}`;
  const more = n.left.length > SHOWN ? ` 외 ${n.left.length - SHOWN}개` : '';
  return {
    title: `${storeLabel} ${n.shiftName} 제출`,
    body: n.left.length ? `${head} · 미완료: ${n.left.slice(0, SHOWN).join(', ')}${more}` : `${head} · 모두 완료`,
  };
}

/**
 * 마감 제출 알림에 덧붙이는 줄(2026-12-29 대표 지시) — 운영진이 마감하면서 그날 근무 정리를 잊지 않게.
 * 마감 조만, 그날 「정리 끝」을 이미 눌렀으면 붙이지 않는다. waiting = 그 지점에서 승인을 기다리는 추가근무.
 */
export function reviewLine(n: { rule: ChecklistShift['rule']; closed: boolean; waiting: number }): string {
  if (n.rule !== 'close' || (n.closed && !n.waiting)) return '';
  return n.waiting ? `근무 정리 · 추가근무 ${n.waiting}건 확인 대기` : '오늘 근무 정리도 확인해 주세요';
}
