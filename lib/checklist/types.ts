import type { StoreId } from '@/lib/types';

// 오픈·마감 체크리스트 공용 타입 — 화면·API 가 함께 쓴다.

/** 조의 key — 지점별로 직접 만든다(2026-12-11). 처음 셋은 open · middle · close. 이름은 ChecklistShift.name */
export type ShiftType = string;
/** 담당 지정을 켰을 때 근무표에서 누구를 이 조로 볼지 — 여는 사람 · 그 밖 · 닫는 사람 · 그날 근무자 모두 */
export type CrewRule = 'open' | 'middle' | 'close' | 'all';
export interface ChecklistShift {
  store: StoreId;
  key: ShiftType;
  name: string;
  rule: CrewRule;
  sortOrder: number;
  deleted?: boolean; // 지운 조 — 지난 기록의 이름용
}
export type Frequency = 'daily' | 'weekly' | 'monthly';

/** 조 key 의 글자 형식만 본다 — 실제로 있는 조인지는 쓰는 쪽에서(openRun · 항목 추가 · 조 편성) */
export const isShiftType = (v: unknown): v is ShiftType => typeof v === 'string' && /^[a-z0-9_]{1,24}$/.test(v);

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
  dueTime?: string | null; // 하는 시각 「07:00」 — 5분 단위, 없어도 된다. 카테고리 안에서 이 순서로 보인다(없으면 맨 아래)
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
  shiftName: string;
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
  shiftName: string; // 조 이름(지운 조면 지울 때의 이름)
  members: CrewMember[];
  leadId: number | null;
  onCrew: boolean; // 내가 이 조인가 — 이 조만 체크·제출한다. 공용 기기는 고른 사람(members)으로 화면이 판정한다
  crewDecided: boolean; // 근무표나 조 수정으로 조가 정해졌는가
  canClaim: boolean; // 조가 정해지지 않은 오늘 — 내가(공용 기기는 고른 사람이) 직접 맡을 수 있다
  canSeePhotos: boolean; // 사진은 운영진과 그 조만 본다
  isLead: boolean; // 내가 책임자인가
  missed: boolean; // 지난날인데 제출되지 않았다
  closed: boolean; // 오늘의 체크 마감 시각이 지났다 — 누구도 체크·제출할 수 없다
  trial?: boolean; // 시험 체크 중인 장(trial.ts) — 날짜 · 조 · 사진을 따지지 않는다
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
  assignment: boolean; // 담당 지정 사용 여부(CREW_ASSIGNMENT) — 꺼져 있으면 지점 직원 누구나
  canAct: boolean; // 오늘 자리에서 체크할 수 있는 날인가
  myName: string; // 체크하면 남을 내 이름 — 저장 전에 먼저 보여 준다
  linked: boolean; // 내 계정이 근무자 명부에 연결돼 있는가
  closedStores: StoreId[]; // 정기 휴무
  unpublishedStores: StoreId[]; // 그날의 주간 스케줄이 배포되지 않아 자동 제안을 못 한 지점
  unlinked: string[]; // 운영진 전용 — 조에 있지만 로그인할 수 있는 계정이 연결되지 않은 근무자
  cards: ChecklistCard[];
}

/** 조 편성 화면(운영진) */
export interface CrewPlan {
  date: string;
  store: StoreId;
  editable: boolean; // 지난날은 고정
  published: boolean;
  people: { id: number; name: string; linked: boolean }[];
  shifts: { key: ShiftType; name: string }[]; // 그 지점의 조(순서대로)
  crews: Record<ShiftType, { autoIds: number[]; memberIds: number[]; leadId: number | null; pinnedLeadId: number | null; submitted: boolean }>;
}
