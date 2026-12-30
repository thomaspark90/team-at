import type { CrewKey } from '@/lib/schedule/crews';

// 조 색(2026-12-29 대표 결정 · 시안 C1) — 오픈 노랑 · 미들 초록 · 마감 남색. 상태색(--tone-warn 42° · --tone-ok 158°)과 같은 계열의 옅은 면이고 글자는 늘 검정(디자인 시스템 D5-B).
// 주 보기의 시간 막대(CrewBars)와 월 보기의 조 띠(MonthCalendar)가 같이 쓴다.
const TONE: Record<CrewKey, [string, string]> = {
  open: ['42 86% 90%', '42 86% 74%'],
  middle: ['158 48% 88%', '158 48% 68%'],
  close: ['222 46% 86%', '222 46% 64%'],
};
export const gradient = (from: string, to: string, dir = 'to right') => `linear-gradient(${dir}, hsl(${from}), hsl(${to}))`;
/** 조 그라데이션 — 막대는 가로(기본), 세로 띠는 'to bottom' */
export const crewGradient = (key: CrewKey, dir?: string) => gradient(TONE[key][0], TONE[key][1], dir);
/** 조의 옅은 단색 — 근무표 이미지의 칸(paintScheduleImage). 그라데이션의 옅은 쪽 끝과 같다 */
export const crewFlat = (key: CrewKey) => `hsl(${TONE[key][0]})`;
/** 조의 진한 단색 — 근무표 이미지의 조 머리줄 점. 그라데이션의 진한 쪽 끝과 같다 */
export const crewDeep = (key: CrewKey) => `hsl(${TONE[key][1]})`;
