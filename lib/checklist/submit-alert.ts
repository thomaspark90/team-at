import { STORES, type StoreId } from '@/lib/types';
import type { ChecklistShift } from './types';

// 제출 알림 판정 · 문구(순수, 2026-12-15 대표 지시) — 오픈 · 마감 조가 제출되면 보낸다. 보내기는 submit-notify.ts.

/** 알림을 보내는 조 — 오픈 · 마감만. 조 이름은 바꿀 수 있어 이름이 아니라 조의 기준(rule)으로 본다. */
export const alertsOnSubmit = (shift: Pick<ChecklistShift, 'rule'> | undefined): boolean => shift?.rule === 'open' || shift?.rule === 'close';

const SHOWN = 3; // 푸시 한 줄에 이름까지 보여 줄 안 한 업무 수

export function submitAlertText(n: { store: StoreId; shiftName: string; byName: string; total: number; left: string[] }): { title: string; body: string } {
  const storeLabel = STORES.find((s) => s.id === n.store)?.label ?? n.store;
  const head = `${n.total - n.left.length}/${n.total} · ${n.byName}`;
  const more = n.left.length > SHOWN ? ` 외 ${n.left.length - SHOWN}개` : '';
  return {
    title: `${storeLabel} ${n.shiftName} 제출`,
    body: n.left.length ? `${head} · 안 함: ${n.left.slice(0, SHOWN).join(', ')}${more}` : `${head} · 모두 완료`,
  };
}
