export type InputMode = 'fixed' | 'manual';

export interface Category {
  name: string;
  items: string[];
}

export interface StoryData {
  date: string;
  backgroundUrl: string;
  inputMode: InputMode;
  categories: Category[];
  manualText: string;
}

export interface BlobItem {
  url: string;
  pathname: string;
  uploadedAt: string;
}

// ---- Garden Service (드립 판매가 추정) ----

// 산식 설정값 (구매용량 1000g / 로스율제외 90% / 투입량 19g=ICE·HOT 평균 / 배수 4~5.5)
export interface PricingSettings {
  capacityG: number; // 구매 용량(g)
  yieldRate: number; // 로스율 제외 비율 (0~1)
  doseG: number; // 드립커피 투입량(g)
  minMult: number; // 권장 하한 배수
  maxMult: number; // 권장 상한 배수
  vatIncluded?: boolean; // 공급가에 부가세 포함 여부 (미지정=별도, 구 기록 호환)
}

// 내 발주 기록 한 건 (같은 원두 재발주 시 원가·판매가 비교용)
export interface PurchaseRecord {
  id: string;
  createdAt: string; // ISO
  bean: string;
  beanEn?: string; // 영문 원두명 — 원두카드 인쇄용 (구 기록엔 없음)
  beanEnConfirmed?: StageReview; // 영문명 확정 — 수령 후 봉투 표기를 보고 확정(또는 재발주 때 이어받음). 없으면 임시 표기 (2026-11-19)
  roastery?: string; // 로스팅사 (구 기록엔 없음)
  orderDate?: string; // 발주 날짜 YYYY-MM-DD (구 기록엔 없음 — createdAt 으로 대체 표시)
  lot?: string; // 재발주분 표시 — 같은 원두를 다른 날 다시 발주하면 붙는다(발주일, lib/garden/lots.ts). 없으면 첫 발주
  roastDate?: string; // 로스팅 날짜 YYYY-MM-DD — 발주 시점엔 모르고, 택배 수령 후 [수령]으로 기재
  tastingNotes?: string; // 테이스팅 노트 — 원두카드 인쇄용 (구 기록엔 없음)
  boardMemo?: string; // 라인업 코멘트 — 레시피 보드에서 원두명과 로스팅일 사이에 보인다(예: 선물). lib/garden/gift.ts (2026-12-10)
  gift?: boolean; // 선물 원두 — 내부 소진용의 한 종류(gift 면 internal 이 없어도 내부 소진용으로 본다) (2026-12-10)
  internal?: boolean; // 내부 소진용 — 판매하지 않는 원두. 판매가 책정 대기·원두카드 요청에서 빠진다. lib/garden/gift.ts (2026-12-10)
  bagPrice?: number | null; // 내부 소진용 원두의 원두(봉투) 시장 판매가 — VAT 포함, 이 발주의 용량(settings.capacityG) 기준. 재료비 파악용
  staffName?: string; // 발주한 스탭이름 — 'OOO님'으로 표시 (구 기록엔 없음)
  store?: StoreId; // 받을 지점 — 발주 카톡 문구용 (2026-11-03 도입, 구 기록엔 없음)
  purchasePrice: number; // 구매가 (구매 용량 기준)
  settings: PricingSettings; // 당시 설정 스냅샷
  costPerCup: number; // 당시 잔당 재료비
  rangeLow: number; // 당시 권장가 하단 (배수 minMult)
  rangeHigh: number; // 당시 권장가 상단 (배수 maxMult)
  chosenMult: number | null; // 사장님이 선택한 배수
  chosenPrice: number | null; // 선택한 배수의 책정 판매가
  priceLog?: PriceChange[]; // 판매가 변경 기록(최신순) — lib/garden/price-log.ts (2026-12-17, 그 전 변경은 없음)
  createdBy?: string; // 저장한 사람 이메일 (구 기록엔 없음)
  priceReview?: StageReview; // 레시피 담당자가 요청한 판매가 재검토
  priceDismissed?: StageReview; // 판매가 설정 화면에서 X로 미책정 목록에서 숨김 (기록은 유지, 다시 보이기 가능)
  recipeReview?: StageReview; // 원두카드 담당자가 요청한 레시피 재검토
  cardRequested?: StageReview; // 원두카드 제작 요청 — 수령 후 [원두카드 요청하기]를 누른 표시(note 있으면 '요청 안 함'). 메일은 이때만 나간다 (2026-11-19)
  cardDone?: StageReview; // 원두카드 인쇄 완료 — 원두카드 담당(디자이너)이 표시, 발주한 사람에게 알림 (2026-11-03)
}

// 판매가 변경 한 줄 — 누가 · 언제 · 얼마에서 얼마로(양재천 책정가, VAT 포함 원). null = 미책정
export interface PriceChange {
  at: string; // ISO
  by: string; // 바꾼 사람 이메일
  byName: string; // 변경 당시 표시 이름
  from: number | null;
  to: number | null;
}

// 발주 흐름(발주→판매가→레시피→원두카드) 중간 단계 담당자가 이전 단계를 되돌릴 때 남기는 표시
export interface StageReview {
  by: string; // 요청한 사람 이메일
  at: string; // ISO
  note?: string;
}

// 로스터리별 원두카드 이미지(로고·QR) — 설정에서 업로드, Blob public URL
export type RoasteryAssets = Record<string, { logo?: string; qr?: string }>;

// 발주 입력 드롭다운 명단 — 설정에서 관리 (스탭이름·로스팅사)
export interface GardenOptions {
  staffNames: string[];
  roasteries: string[];
}

export interface PurchaseStore {
  records: PurchaseRecord[];
}

// 드립 레시피 푸어링 한 단계 (뜸 포함, 순서대로)
export interface PourStep {
  water: number; // 물 투입량(g)
  at?: string; // 시작 시각 'm:ss' (프리셋에 있을 때만)
  label?: string; // 표기 (뜸/1차/… 비면 순번으로 표시)
}

export type BrewType = 'ice' | 'hot';

// 원두별 드립 레시피 — 원두(normalize 키)마다 ICE/HOT 하나씩
export interface DripRecipe {
  id?: string; // 기록별 blob 저장 키 — beanKey+brewType 업서트 키와 별개의 영속 id (구 기록은 이관 시 주입)
  beanKey: string; // normalize(bean) — brewType·store 와 함께 upsert 키
  brewType?: BrewType; // 없으면 ice (구 기록 호환)
  store?: StoreId; // 레시피 지점 — 없으면 양재천(지점 분리 2026-10-30 이전 기록). 판교 레시피의 grindMesh 는 판교 EK43 다이얼
  bean: string; // 표시용 원두명 (마지막 저장 시점 표기)
  doseG: number | null; // 투입량(g)
  waterG: number | null; // 총 물량(g, 푸어링 합) — 물은 1g≈1ml지만 표기는 g로 통일
  pours?: PourStep[] | null; // 푸어링 단계 (구 기록엔 없음)
  bypassG?: number | null; // 가수(g) — 추출 후 서버에 더하는 물. 추출량·추출비에 포함하지 않는다 (lib/garden/bypass.ts)
  tempC: number | null; // 물 온도(°C)
  grind: string; // 분쇄도 텍스트 (구 기록 호환 — grindMesh가 있으면 그쪽 우선)
  grindMesh?: number | null; // 분쇄도 수치 (EK43 양재천 기준, 0.1 단위)
  totalTime: string; // 총 추출 시간 (예: 2:30)
  notes: string; // 푸어링/메모
  presetId?: string | null; // 적용한 프리셋 (lib/drip-presets.ts) — 직접 입력이면 null
  createdAt?: string; // ISO — 최초 등록 시점 (구 기록은 저장 시 이력 최초 시각으로 백필)
  updatedAt: string; // ISO — 대시보드 정렬 기준
  updatedBy?: string; // 저장한 사람 이메일
  updatedByName?: string; // 레시피 보드(공용 태블릿)에서 수정할 때 고른 스탭 이름 — 있으면 이쪽이 실제 수정자
  history?: DripRecipeSnapshot[]; // 이전 버전 (최신순, 최대 20개)
  // 판교 EK43 수동 보정 — 물 pH·미네랄 차이로 산식이 절대적이지 않아 지점에서 직접 조정.
  // null/없음 = 산식 자동 환산 사용. 양재천 grindMesh가 바뀌면 자동값으로 복귀(이력 기록).
  pangyoMesh?: number | null;
  pangyoMeshHistory?: PangyoMeshChange[]; // 보정 이력 (최신순, 최대 20개)
}

// 판교 분쇄도 보정 이력 한 건 — mesh null = 산식 자동값으로 복귀.
// baseMesh(보정 당시 양재천 기준값)가 있어야 나중에 Δ = mesh - 산식(baseMesh)를 복원해
// '판교 물 보정 상수'로 캘리브레이션에 환류할 수 있다.
export interface PangyoMeshChange {
  mesh: number | null;
  baseMesh?: number | null; // 보정 당시 양재천 EK43 기준 분쇄도
  updatedAt: string;
  updatedBy?: string;
  reason?: string;
}

// 레시피 이전 버전 스냅샷 — 덮어쓰기 저장 시 직전 값을 보관 (자체 이력은 없음)
export type DripRecipeSnapshot = Omit<DripRecipe, 'beanKey' | 'brewType' | 'bean' | 'history'>;

// 추출 평가 한 건 — 레시피로 내린 뒤 스탭이 남기는 칩 의견 (태블릿 레시피 보드).
// 레시피를 자동으로 바꾸지 않는다 — 담당자가 모아 보고 레시피 탭에서 직접 수정.
export interface BrewFeedback {
  id: string;
  createdAt: string; // ISO
  createdBy?: string; // 로그인 계정 이메일 (공용 태블릿이면 같은 계정일 수 있어 staffName 이 실제 작성자)
  staffName: string; // 이름 토글로 고른 스탭
  store: StoreId; // 내린 지점 — 그라인더가 달라 지점별로 따로 집계
  beanKey: string;
  bean: string;
  brewType: BrewType;
  recipeVersion: string; // 평가 당시 레시피 updatedAt — 레시피가 바뀌면 이전 버전 의견과 구분
  issues: string[]; // 개선 필요 칩 id (lib/garden/brew-feedback.ts)
  baseMesh: number | null; // 평가 당시 그 지점 분쇄도
  nextMesh: number | null; // 다음 분쇄도 제안 (슬라이더) — baseMesh 없으면 null
  memo: string;
  practice?: boolean; // 연습 — 그 지점에서 대기 중(판매 전)인 원두로 내린 레시피 세팅 · 연습 추출. 저장할 때 서버가 판정(2026-11-26). 그 전 기록에는 없다
}

export interface RecipeStore {
  recipes: DripRecipe[];
}

// 원두 등록 시점 — 해당 원두 레시피들의 createdAt(없으면 이력 최초 저장 시각, 그것도 없으면 updatedAt) 중 가장 이른 값
export function beanRegisteredAt(recipes: (DripRecipe | null | undefined)[]): string | null {
  let min: string | null = null;
  for (const r of recipes) {
    if (!r) continue;
    const oldest = r.history?.length ? r.history[r.history.length - 1].updatedAt : null;
    const t = r.createdAt ?? oldest ?? r.updatedAt;
    if (t && (!min || t.localeCompare(min) < 0)) min = t;
  }
  return min;
}

// D+ 배지 경고 단계 — D+24 넘으면(D+25부터) 주의, D+31부터 심각 (기본은 undefined → muted 색 유지)
// 색은 호출부에서 디자인 시스템 토큰(amber/destructive)으로 매핑한다 — 하드코딩 hex 금지(§7).
export type DPlusLevel = 'warn' | 'bad' | undefined;
export function dPlusLevel(days: number): DPlusLevel {
  if (days >= 31) return 'bad';
  if (days >= 25) return 'warn';
  return undefined;
}

// 등록 시점부터 지난 일수 (등록 당일 = D+0, 달력일 기준)
export function daysSince(iso: string): number {
  const from = new Date(iso);
  from.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((today.getTime() - from.getTime()) / 86400000));
}

export type BeanStatus = 'active' | 'soldout';

// 지점 — 소진은 지점 단위로 관리
export type StoreId = 'pangyo' | 'yangjae';
export const STORES: { id: StoreId; label: string; short: string }[] = [
  { id: 'pangyo', label: '판교점', short: '판교' },
  { id: 'yangjae', label: '양재천점', short: '양재천' },
];

// 원두 단위 메타 — ICE/HOT 공통 정보 (테이스팅 노트·지점별 재고량)
export interface BeanMeta {
  beanKey: string; // normalize(원두명) — upsert 키
  bean: string; // 표시용 원두명
  tasting: string; // 테이스팅 노트 (산미·단맛·향 표현)
  tastingEdited?: boolean; // 레시피에서 노트를 직접 편집함 — true 면 비어 있어도 이 값을 쓰고, 아니면 발주 때 노트를 대신 쓴다
  stockByStore?: Partial<Record<StoreId, number>>; // 지점별 재고량 % (100/80/…/0) — 없으면 100
  soldoutStores?: StoreId[]; // 구버전 호환 — 포함된 지점은 재고 0%로 해석
  status?: BeanStatus; // 구버전 호환 — soldout이면 전 지점 재고 0%로 해석
  waitingStores?: StoreId[]; // 판매 대기 지점 — 레시피는 있지만 아직 판매 전(그 지점 보드에서 '대기'로 빠짐, 2026-11-01)
  archivedAt?: string | null; // 보관 시각(두 지점 공통) — 레시피 탭에서 빠지고 보관함으로. 이후 새 발주가 들어오면 자동 해제로 간주
  archivedByStore?: Partial<Record<StoreId, string>>; // 지점별 품절 시각 — 라인업에서 [품절]을 누른 지점만 내려간다(2026-11-29). archivedAt 은 그 이전의 공통 보관
  updatedAt: string;
  updatedBy?: string;
}

// 재고량 선택지 (%)
export const STOCK_LEVELS = [100, 80, 60, 40, 20, 0];

// 지점별 재고 % — stockByStore 우선, 없으면 구버전 소진 기록으로 해석 (기본 100)
export function stockOf(meta: BeanMeta | undefined, storeId: StoreId): number {
  const v = meta?.stockByStore?.[storeId];
  if (v != null) return v;
  const sold = meta?.soldoutStores ?? (meta?.status === 'soldout' ? STORES.map((s) => s.id) : []);
  return sold.includes(storeId) ? 0 : 100;
}

export interface BeanMetaStore {
  beans: BeanMeta[];
}

// 스탭밀 메뉴 아카이브 한 건 — 스토리 다운로드 시점의 메뉴 스냅샷
export interface StaffMealRecord {
  id: string;
  createdAt: string; // ISO (저장 시각)
  date: string; // 배지 날짜 (예: 5/12)
  inputMode: InputMode;
  categories: Category[];
  manualText: string;
  createdBy: string; // 저장한 사람 이메일
}

export interface StaffMealStore {
  records: StaffMealRecord[];
}
