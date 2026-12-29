// 인사 메뉴(2026-12-16 대표 지시) — 사람에 관한 화면을 한 묶음으로. 권한 키(schedule)와 주소(/garden/schedule/*)는 예전 그대로라
// 저장된 권한 · 메일 링크 · 즐겨찾기가 바뀌지 않는다. 근무표는 이 메뉴가 열린 사람 모두, 나머지는 운영진만 본다(API 가 강제).
// me — 이 계정에 이어진 명부의 직원 id(schedule_staff.user_id). 근무표의 「내 스케줄」이 쓴다. 이어지지 않았으면 null
export type PeoplePending = { editor: boolean; signups: number; leaves: number; swaps: number; adjusts: number; checks: number; me: number | null };
export const NO_PENDING: PeoplePending = { editor: false, signups: 0, leaves: 0, swaps: 0, adjusts: 0, checks: 0, me: null };

export type PeopleTab = { href: string; label: string; count: (p: PeoplePending) => number };
export const PEOPLE_TABS: PeopleTab[] = [
  { href: '/garden/schedule', label: '근무표', count: (p) => p.swaps }, // 교대 요청은 근무표를 바꾸는 일이라 여기서 처리한다
  { href: '/garden/schedule/daily', label: '근무 정리', count: (p) => p.adjusts }, // 추가근무 확인 대기(2026-12-29) — 그날 마감하면서 승인 · 줄어든 근무 표기
  { href: '/garden/schedule/staff', label: '직원 명부', count: (p) => p.signups },
  { href: '/garden/schedule/leave', label: '연차', count: (p) => p.leaves },
  { href: '/garden/schedule/monthly', label: '근무시간', count: (p) => p.checks }, // 월말 확인에서 「다른 점이 있어요」라고 답한 사람(2026-12-29)
];

/** 메뉴 배지 — 탭마다의 숫자를 더한 값과 늘 같다 */
export const pendingTotal = (p: PeoplePending) => PEOPLE_TABS.reduce((n, t) => n + t.count(p), 0);
