import { effectiveActual } from '@/lib/schedule/time';
import type { Shift } from '@/lib/schedule/types';
import { STORES, type StoreId } from '@/lib/types';

// 화면을 처음 열 때 먼저 보여 줄 지점 — 판정만 한다(순수 함수). 읽기는 app/api/account/home-store.
//   1) 공용 기기로 지정된 계정 → 그 기기의 지점 (2026-12-16 대표 지시)
//   2) 오늘 근무표의 지점 — 하루에 두 지점이면 지금 근무 중이거나 곧 시작할 쪽
//   3) 지점이 하나만 배정된 계정 → 그 지점 (2026-11-29)
//   4) 두 지점 겸직인데 오늘 근무가 없으면 → 다음 근무 지점
//   5) 모두 없으면 null — 기기에 남은 선택이나 화면의 기본값을 그대로 쓴다

/** 다음 근무를 찾는 범위(일) */
export const LOOKAHEAD_DAYS = 7;

export interface HomeStoreInput {
  deviceStores: string[]; // finance.checklist_devices
  assignedStores: string[]; // 계정(profiles.stores), 비어 있으면 명부(schedule_staff.stores)
  shifts: Shift[]; // 이 사람의 오늘 ~ LOOKAHEAD_DAYS 일 근무(계획 · 실제)
  isPublished: (s: Shift) => boolean; // 작성 중인 주의 계획은 근무로 치지 않는다
  today: string; // KST YYYY-MM-DD
  nowMin: number; // KST 0시 기준 분
}

const onlyOne = (list: string[]): StoreId | null => {
  const valid = STORES.map((s) => s.id).filter((id) => list.includes(id));
  return valid.length === 1 ? valid[0] : null;
};

export function resolveHomeStore({ deviceStores, assignedStores, shifts, isPublished, today, nowMin }: HomeStoreInput): StoreId | null {
  const device = onlyOne(deviceStores);
  if (device) return device;

  const work = effectiveActual(shifts, isPublished)
    .filter((s) => !s.isOff && s.start != null && s.end != null)
    .sort((a, b) => a.date.localeCompare(b.date) || a.start! - b.start!);
  const todays = work.filter((s) => s.date === today);
  // 아직 끝나지 않은 첫 근무, 다 끝났으면 마지막 근무
  const current = todays.find((s) => s.end! > nowMin) ?? todays[todays.length - 1];
  if (current) return current.store;

  return onlyOne(assignedStores) ?? work.find((s) => s.date > today)?.store ?? null;
}
