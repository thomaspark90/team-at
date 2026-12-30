import type { StoreId } from '@/lib/types';
import type { PublishChange } from './publish-diff';
import type { SheetStatus } from './sheet-sync/status';

// 근무 스케줄 공용 타입 — 화면·API·시트 이관이 함께 쓴다.

export type ShiftKind = 'plan' | 'actual';
export type LeaveType = 'annual' | 'sick' | 'off' | 'sub_worked' | 'sub_off' | 'unavailable';

export const LEAVE_LABEL: Record<LeaveType, string> = {
  annual: '연차',
  sick: '병가',
  off: '오프',
  sub_worked: '대체근무',
  sub_off: '대체휴무',
  unavailable: '근무 불가', // 직원이 말한 불가일 — 운영진이 대신 입력(2026-11-06). 잔여 연차와 무관
};

export interface LeaveMark {
  staffId: number;
  date: string;
  type: LeaveType;
  pending?: boolean; // 아직 승인되지 않은 신청 — 표에는 보이되 경고는 내지 않는다
}

// 그날 휴가인 사람 — 누구에게나 내려가므로 종류(연차 · 병가 …)는 싣지 않는다. 승인된 연차 · 병가 · 오프 · 대체휴무만(신청 중 · 근무 불가 · 대체근무 제외).
export const AWAY_TYPES: LeaveType[] = ['annual', 'sick', 'off', 'sub_off'];
export interface AwayMark {
  staffId: number;
  date: string;
}

// 연차 신청 — 승인되면 leave_records 가 된다. 지금은 운영진이 대신 접수(source editor), 직원 앱 신청은 app.
export const LEAVE_REQUEST_TYPES: LeaveType[] = ['annual', 'sick', 'off'];
export interface LeaveRequest {
  id: number;
  staffId: number;
  date: string;
  type: LeaveType;
  note: string;
  status: 'pending' | 'approved' | 'rejected';
  source: 'editor' | 'link' | 'app';
  requestedAt: string;
  decidedAt: string | null;
  decisionNote: string;
}

export interface Segment {
  start: number; // 0시 기준 분
  end: number;
}

export interface Shift extends Partial<Segment> {
  id: number;
  date: string; // YYYY-MM-DD
  store: StoreId;
  staffId: number;
  kind: ShiftKind;
  isOff: boolean;
  source: 'app' | 'sheet' | 'clock'; // clock = 출퇴근 기록으로 생긴 실제 근무
  uncertain: boolean;
}

// 역할·책임 태그 — 운영진이 신설·편집한다(finance.schedule_tags, 2026-11-06). key 는 DB 저장값이라 바꾸지 않는다.
// 역할(role): 시간대별 표의 색 점. 책임 태그(duty): 순서 = 체크리스트 책임자 우선순위. 아래는 시드이자 표가 비었을 때의 기본값.
export type TagKind = 'role' | 'duty';
export interface TagDef {
  key: string;
  label: string;
  color?: string; // 역할만
}
export const TAG_LABEL_MAX = 8;
export const TAG_MAX = 12;
export const DEFAULT_ROLES: TagDef[] = [
  { key: 'bread', label: '제빵', color: '#F3EAD3' },
  { key: 'pastry', label: '제과', color: '#F3EAD3' },
  { key: 'cold', label: '콜드', color: '#3B82F6' },
  { key: 'hot', label: '핫', color: '#EF4444' },
  { key: 'barista', label: '커피', color: '#FACC15' },
  { key: 'dish', label: '디쉬', color: '#22C55E' },
];
export const DEFAULT_DUTY_TAGS: TagDef[] = [
  { key: 'manager', label: '매니저' },
  { key: 'sub_manager', label: '서브 매니저' },
];
export type StaffRole = string;
export type DutyTag = string;

// 고용 형태 — 파트타임은 주 소정근로시간으로 법정 연차를 비례 계산한다. 집계·경고 기준은 같다.
export type Employment = 'regular' | 'part_time';
export const EMPLOYMENT_LABEL: Record<Employment, string> = { regular: '정규', part_time: '파트타임' };
export const isEmployment = (v: unknown): v is Employment => v === 'regular' || v === 'part_time';

export interface Staff {
  id: number;
  name: string;
  homeStore: StoreId; // 기본 지점 — 체크리스트 담당 판정·명부 정렬 기준
  stores: StoreId[]; // 근무 지점 — 이 지점들의 근무표에 행으로 나온다. 기본 지점을 항상 포함
  joinedOn: string | null;
  active: boolean;
  roles: StaffRole[];
  dutyTag: DutyTag | null; // 운영진 명부 조회에만 채워진다
  employment: Employment;
  weeklyHours: number | null; // 주 소정근로시간 — 파트타임 연차 비례용. 비면 비례 계산 안 함
  hourlyWage: number | null; // 시급(원) — 월 집계 예상 인건비. 운영진 명부 조회에만 채워진다
}

// 근무 파트 — 칸 편집기의 한 번 누르기 버튼. 지점별로 운영진이 고친다(finance.schedule_shift_presets).
export interface ShiftPreset extends Segment {
  label: string;
}
export const PRESET_LABEL_MAX = 12;
export const PRESET_MAX = 12;
export const TEMPLATE_NAME_MAX = 20; // 주 템플릿 이름

// 고정 근무 패턴 — 사람·지점·요일(0=월…6=일, 2026-12-15 주 시작 변경)별 기본 근무(finance.schedule_staff_patterns)
export interface PatternDay extends Segment {
  dow: number;
}

export interface WeekData {
  weekStart: string;
  days: string[];
  store: StoreId;
  editor: boolean;
  published: boolean;
  publishedStores: StoreId[]; // 이 주가 배포된 지점 — 작성 중 계획을 근무로 치지 않기 위해
  publishedAt: string | null;
  staff: Staff[];
  shifts: Shift[];
  notes: Record<string, string>; // 운영진에게만 채워진다
  presets: ShiftPreset[]; // 이 지점의 근무 파트
  roles: TagDef[]; // 역할 목록(색 점·버튼)
  leaves: LeaveMark[]; // 이 주의 연차·불가 기록(운영진에게만) — 칸 표시·충돌 경고
  away: AwayMark[]; // 이 주에 휴가인 이 지점 사람 — 달력 칸의 회색 이름(2026-12-30). 직원에게는 배포된 주만
  streakBefore: Record<number, number>; // 사람별 주 시작 전날까지의 연속 근무일(운영진에게만)
  changes: PublishChange[]; // 직전 배포 대비 이번 배포에서 바뀐 칸(배포된 주만)
  unpublishedChanges: number; // 배포 후 고친 칸 수(운영진에게만) — 0 이 아니면 다시 배포해야 직원에게 보인다
  acked: number[]; // 이번 배포를 확인한 직원 id
  sheet?: SheetStatus | null; // 이 지점 계획의 기준 시트와 마지막 반영(운영진에게만) — 없으면 시트 연결 안 됨
}
