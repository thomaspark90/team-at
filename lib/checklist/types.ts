import type { StoreId } from '@/lib/types';

// 오픈·마감 체크리스트 공용 타입 — 화면·API 가 함께 쓴다.

export type ShiftType = 'open' | 'middle' | 'close';
export type Frequency = 'daily' | 'weekly' | 'monthly';

export const SHIFT_LABEL: Record<ShiftType, string> = { open: '오픈', middle: '미들', close: '마감' };
export const SHIFT_TYPES: ShiftType[] = ['open', 'middle', 'close'];
export const isShiftType = (v: unknown): v is ShiftType => typeof v === 'string' && (SHIFT_TYPES as string[]).includes(v);

export interface ChecklistItem {
  id: number;
  store: StoreId;
  shiftType: ShiftType;
  section: string;
  label: string;
  detail: string;
  frequency: Frequency;
  weekday: number | null; // 0=일. weekly=그 요일, monthly=매월 monthWeek째 그 요일
  monthWeek?: number; // monthly 일 때만 — 1=첫째 … 4=넷째, 5=마지막. 없으면 첫째
  photoRequired: boolean;
  active: boolean;
  origin: 'sheet' | 'proposal' | 'app';
  sortOrder: number;
  categoryId?: number | null; // 카테고리(2026-12-11) — 비었거나 지워졌으면 그 지점의 첫 카테고리로 본다
}

/** 체크 화면 헤더의 탭 — 지점별로 관리 담당이 만든다 */
export interface ChecklistCategory {
  id: number;
  store: StoreId;
  name: string;
  sortOrder: number;
}

export interface ChecklistCheck {
  id: number;
  itemId: number;
  status: 'done' | 'skipped';
  skipReason: string | null;
  hasPhoto: boolean;
  photoExpired: boolean; // 보관 기간이 지나 사진만 지워졌다
  photoTakenAt: string | null;
  doneByName: string;
  doneAt: string;
}

export interface Worker {
  id: number;
  name: string;
  onDuty: boolean; // 오늘 근무표에 있다
}

/** 항목 제안 — 근무자가 남기고 관리 담당·운영진이 반영·보류한다 */
export type SuggestionStatus = 'open' | 'accepted' | 'dismissed';
export interface ChecklistSuggestion {
  id: number;
  itemId: number;
  itemLabel: string;
  shiftType: ShiftType;
  body: string;
  byName: string;
  createdAt: string;
  status: SuggestionStatus;
  handledByName: string | null;
  handledAt: string | null;
}

export interface CrewMember {
  id: number;
  name: string;
  linked: boolean;
}

/** 지점·날짜·조 한 장 — 화면이 그대로 그린다. */
export interface ChecklistCard {
  store: StoreId;
  date: string;
  shiftType: ShiftType;
  members: CrewMember[];
  leadId: number | null;
  onCrew: boolean; // 내가 이 조인가
  isLead: boolean; // 내가 책임자인가
  missed: boolean; // 지난날인데 제출되지 않았다
  closed: boolean; // 오늘의 체크 마감 시각이 지났다 — 누구도 체크·제출할 수 없다
  deadline: string | null; // 이 지점의 체크 마감 시각('19:00'), 없으면 null
  takeovers: { name: string; at: string }[];
  reopens: { name: string; at: string }[];
  submittedAt: string | null;
  submittedByName: string | null;
  items: ChecklistItem[];
  checks: ChecklistCheck[];
}

export interface ChecklistDay {
  date: string;
  today: string;
  editor: boolean;
  canManageItems: boolean;
  manageStores: StoreId[]; // 항목을 관리할 수 있는 지점 — 운영진은 전 지점, 관리 담당은 지정된 지점
  deviceStores: StoreId[]; // 이 계정이 공용 기기인 지점 — 체크 전에 근무자 이름을 고른다
  categories: ChecklistCategory[]; // 전 지점 — 카드가 자기 지점 것만 골라 탭을 그린다
  workers: Partial<Record<StoreId, Worker[]>>; // 공용 기기의 이름 고르기 목록(오늘 근무자 먼저)
  assignment: boolean; // 담당 지정 사용 여부(CREW_ASSIGNMENT) — 꺼져 있으면 조·책임자 없이 지점 직원 누구나
  canAct: boolean; // 오늘 자리에서 체크할 수 있는 날인가
  linked: boolean; // 내 계정이 근무자 명부에 연결돼 있는가
  closedStores: StoreId[]; // 정기 휴무
  unpublishedStores: StoreId[]; // 그날의 주간 스케줄이 배포되지 않아 자동 제안을 못 한 지점
  unlinked: string[]; // 운영진 전용 — 조에 있지만 로그인할 수 있는 계정이 연결되지 않은 근무자
  takeoverOptions: { store: StoreId; shiftType: ShiftType }[]; // 내가 대신 맡을 수 있는 오늘 체크리스트
  cards: ChecklistCard[];
}

/** 조 편성 화면(운영진) */
export interface CrewPlan {
  date: string;
  store: StoreId;
  editable: boolean; // 지난날은 고정
  published: boolean;
  people: { id: number; name: string; linked: boolean }[];
  crews: Record<ShiftType, { autoIds: number[]; memberIds: number[]; leadId: number | null; pinnedLeadId: number | null; submitted: boolean }>;
}
