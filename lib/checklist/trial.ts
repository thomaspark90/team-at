import type { StoreId } from '@/lib/types';

// 시험 체크(2026-12-29 대표 지시) — 명단(finance.checklist_testers)에 든 계정은 지정된 지점에서 잠금 없이 체크 · 제출해 본다.
// 풀리는 것: 그날 그 조 담당만 · 체크 기한 · 오늘만 · 직원 공개 전 지점 · 정기 휴무 · 사진 필수 · 당일만 다시 열기.
// 남는 것: 제출한 장은 「다시 열기」를 눌러야 고친다. 앞날은 열지 않는다. 공용 기기의 4자리 잠금은 기기 계정의 것이라 여기서 다루지 않는다.
// 기록은 실제 장에 그대로 남는다 — 운영 중인 지점을 명단에 넣으면 그날 근무자 기록과 섞인다. 시험이 끝나면 명단에서 뺀다.

/** 이 계정이 이 지점에서 시험 체크를 하는가 */
export const isTrialFor = (a: { trialStores?: StoreId[] }, store: unknown): boolean => !!a.trialStores?.includes(store as StoreId);
