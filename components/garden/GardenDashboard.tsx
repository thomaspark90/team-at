'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { BeanMeta, BrewType, DripRecipe, DripRecipeSnapshot, PourStep, PurchaseRecord, StoreId } from '@/lib/types';
import { STORES, STOCK_LEVELS, stockOf } from '@/lib/types';
import { roastInfo, restStage, restTitle } from '@/lib/garden/roast';
import { restClass } from './rest-class';
import BrewerEditLink from './BrewerEditLink';
import { costPerCup } from '@/lib/pricing';
import { currentCost } from '@/lib/garden/brew-cost';
import { applyPreset, presetById } from '@/lib/drip-presets';
import { flavorGradient } from '@/lib/flavor-colors';
import { toast } from '@/components/Toast';
import type { GrinderProfiles } from '@/lib/grinder-calibration';
import { convertDial, pangyoDialText } from '@/lib/grinder-calibration';
import { latestAlignmentDate, type AlignmentEvent } from '@/lib/grinder-alignments';
import { fmtDate } from '@/lib/garden/format';
import { ETC, countryOf, isBeanArchived, resolveTasting } from '@/lib/garden/bean-groups';
import { beanKeyOf, previousLotRecipe } from '@/lib/garden/lots';
import { recipeChanges, recipeEditor, recipesForStore, sameRecipeSlot } from '@/lib/garden/recipe-store';
import { recentDefaults } from '@/lib/garden/recent-defaults';
import { POUR_COUNT_OPTS, pourCountOf, withPourCount, withPourDelta, withTotalWater } from '@/lib/garden/pour-count';
import { brewOnStyle } from '@/lib/garden/brew-colors';
import { bypassOf, bypassText } from '@/lib/garden/bypass';
import { isInternal, needsPrice } from '@/lib/garden/gift';
import { QUICK_FIELDS, fmtTime, parseTime, type QuickField } from '@/lib/garden/recipe-quick-edit';
import PourTimeEditor from '@/components/garden/PourTimeEditor';
import { startsOf, withStarts } from '@/lib/garden/pour-time';
import StepField, { Stepper, stepValue } from '@/components/garden/StepField';
import SegmentControl from '@/components/nav/SegmentControl';
import TastingNoteEditor from '@/components/garden/TastingNoteEditor';
import RecipeLedger, { type LedgerRow, type LedgerSlot } from '@/components/garden/RecipeLedger';
import ArchiveCountryTabs, { TAB_ALL, TAB_ETC, useCountryTabs } from '@/components/garden/board/ArchiveCountryTabs';
import RecipeBoardFab from './RecipeBoardFab';
import { fetchMyAccess } from '@/lib/access/tab-access-client';
import { cachedLedger, loadLedger } from '@/lib/garden/ledger-client';
import { invalidateNavCounts } from '@/lib/garden/nav-counts-client';
import { baseDoseG } from '@/lib/garden/brew-cost';
import { storePrice, storePriceNote } from '@/lib/garden/store-price';
import { useStoreOffsets } from '@/lib/garden/store-offsets-client';
import { useLedgerOrders } from '@/components/garden/LedgerOrders';
import { useLedgerPricing } from '@/components/garden/LedgerPricing';
import { useHomeStore } from '@/lib/garden/home-store-client';

// 카드 헤더의 지점별 재고량 칩(판교 100% · 양재천 100%) — 2026-10-31 대표 지시로 '일단' 숨김.
// 재고 데이터·알림 로직은 그대로라 true 로 바꾸면 바로 복구된다.
const SHOW_STOCK_CHIPS = false;
// 레시피 목록 필터 칩의 '설정 필요' — 국가명과 겹치지 않는 값

const won = (n: number) => `${Math.round(n).toLocaleString('ko-KR')}원`;

const BREW_TYPES: BrewType[] = ['hot', 'ice']; // 화면 표시 순서 — HOT 먼저(2026-11-04)
const btOf = (r: DripRecipe): BrewType => r.brewType ?? 'ice';
const btLabel = (bt: BrewType) => bt.toUpperCase();
const housePresetId = (bt: BrewType) => (bt === 'ice' ? 'house-ice' : 'house-hot');

// ---- 드랍다운 선택지 (도징·온도·시간·총 추출량·가수는 − / + 스테퍼 — 범위는 QUICK_FIELDS) ----
const POUR_OPTS = Array.from({ length: 17 }, (_, i) => 20 + i * 5); // 푸어링당 20~100g (5g, 2026-10-31 확장)
// 분쇄도 (EK43 양재천 기준) — 0.1 단위 스테퍼(« » 0.5), 범위는 태블릿 레시피 보드와 같은 QUICK_FIELDS.mesh(2.0~15.0)
const MESH_MIN = QUICK_FIELDS.mesh.min;
const MESH_MAX = QUICK_FIELDS.mesh.max;
const meshFmt = (n: number) => n.toFixed(1);

// 프리셋/구 기록 값이 범위 밖이면 그 값도 선택지에 포함해 표기 유지
const withCur = (opts: number[], cur: number | null) =>
  cur != null && !opts.includes(cur) ? [...opts, cur].sort((a, b) => a - b) : opts;

const pourName = (p: PourStep, i: number) => p.label ?? (i === 0 ? '뜸' : `${i}차`);

const ghostBtn: React.CSSProperties = {
  background: 'none',
  border: 'none',
  cursor: 'pointer',
  padding: 0,
};

// 비율 표기 (1 : n.n) — 도징·물량 둘 다 있을 때만
const ratioOf = (doseG: number | null | undefined, waterG: number | null | undefined) =>
  doseG && waterG ? `1 : ${(waterG / doseG).toFixed(1).replace(/\.0$/, '')}` : null;

// 레시피 편집 폼 상태 (셀렉트 값은 문자열, '' = 미설정)
interface Draft {
  beanKey: string;
  bean: string;
  brewType: BrewType;
  store: StoreId; // 레시피 지점 — 판교 레시피의 분쇄도는 판교 EK43 다이얼
  presetId: string;
  doseG: string;
  tempC: string;
  grindMesh: string; // '' = 미설정, 그 외 '6.5' 형태
  totalTime: string;
  pours: PourStep[];
  bypassG: number; // 가수(g) — 0 = 없음. 추출량·비율에 포함하지 않는다
  notes: string; // 사용자가 직접 쓴 메모만 — 추천 안내문은 notesHint(placeholder)로만 노출
  notesHint: string;
  tasting: string; // 테이스팅 노트 (원두 공통 — 저장 시 garden-beans로 별도 업서트)
}

// 타입별 매장 기준 안내문 — 메모 칸 회색 placeholder로만 쓰고 저장하지 않는다
const houseHint = (bt: BrewType) => {
  const p = presetById(housePresetId(bt));
  return p ? applyPreset(p).notes : '';
};

// 구 기록의 분쇄도 텍스트(예: 'EK43(양재천) 6.5')에서 수치만 추출.
// 첫 숫자를 그대로 잡으면 'EK43'의 43이 걸리므로, EK43 다이얼로 말이 되는
// 범위(4~13)의 숫자만 mesh로 인정한다.
const meshFromLegacy = (grind: string) => {
  const nums = (grind.match(/\d+(\.\d+)?/g) ?? []).map(Number);
  const mesh = nums.find((n) => n >= 4 && n <= 13);
  return mesh != null ? String(mesh) : '';
};

const draftFromRecipe = (r: DripRecipe): Draft => ({
  beanKey: r.beanKey,
  bean: r.bean,
  brewType: btOf(r),
  store: r.store ?? 'yangjae',
  presetId: r.presetId ?? '',
  doseG: r.doseG != null ? String(r.doseG) : '',
  tempC: r.tempC != null ? String(r.tempC) : '',
  grindMesh: r.grindMesh != null ? meshFmt(r.grindMesh) : meshFromLegacy(r.grind),
  totalTime: r.totalTime,
  // 푸어링 없이 총 물량만 있는 구 기록은 한 단계로 변환해 표시
  pours: r.pours ?? (r.waterG != null ? [{ water: r.waterG, label: '총 물량' }] : []),
  bypassG: bypassOf(r),
  notes: r.notes,
  notesHint: houseHint(btOf(r)),
  tasting: '', // openEditor에서 원두 공통 노트로 채움
});

// 새 레시피 — 해당 타입의 매장 기준 프리셋으로 채워서 시작
const presetDraft = (beanKey: string, bean: string, brewType: BrewType, store: StoreId): Draft => {
  const presetId = housePresetId(brewType);
  const p = presetById(presetId);
  const a = applyPreset(p!);
  return {
    beanKey,
    bean,
    brewType,
    store,
    presetId,
    doseG: String(a.doseG),
    tempC: a.tempC != null ? String(a.tempC) : '',
    grindMesh: a.grindMesh != null ? meshFmt(a.grindMesh) : '',
    totalTime: a.totalTime,
    pours: a.pours,
    bypassG: 0,
    notes: '',
    notesHint: a.notes,
    tasting: '', // openEditor에서 원두 공통 노트로 채움
  };
};

// 원두 하나 = ICE/HOT 레시피 슬롯 한 쌍
interface BeanGroup {
  beanKey: string;
  bean: string;
  ice: DripRecipe | null;
  hot: DripRecipe | null;
  latestUpdate: string;
}

// section: 'unset' = 가든 대시보드(미설정 원두만) / 'recipes' = 필터커피 탭(카드 전체, 국가별)
// 편집기 오버레이는 두 모드 공통.
// toolbar·reloadKey·receiveId 는 원두 장부(BeanLedger)가 넘긴다 — 하단 고정 버튼 묶음에 들어갈 버튼([원두 발주]) · 발주 저장 뒤 다시 불러오기 · 수령 창 바로 열기
export default function GardenDashboard({
  section = 'recipes',
  toolbar,
  reloadKey = 0,
  receiveId = null,
}: {
  section?: 'unset' | 'recipes';
  toolbar?: React.ReactNode;
  reloadKey?: number;
  receiveId?: string | null;
}) {
  // 직전에 받아 둔 장부가 있으면(다른 화면에 다녀온 경우) 그걸로 바로 그리고, 새 응답으로 조용히 바꾼다 (lib/garden/ledger-client)
  const [purchases, setPurchases] = useState<PurchaseRecord[]>(() => cachedLedger()?.purchases ?? []);
  // 필터커피 목록 판매가 인라인 수정 — saleprice 탭 권한(mine=null 은 전체 허용). 실제 검증은 서버 PATCH
  const [canEditPrice, setCanEditPrice] = useState(false);
  // 필터커피 화면의 도구 링크(분쇄도 측정·원두카드) — 메뉴에서 뺀 화면이라 여기서 들어간다(2026-11-24). 권한 있는 것만 보인다
  const [toolTabs, setToolTabs] = useState<string[]>([]);
  useEffect(() => {
    fetchMyAccess().then((a) => {
      setCanEditPrice(a.mine == null || a.mine.includes('saleprice'));
      setToolTabs(['calibration', 'beancard'].filter((k) => a.mine == null || a.mine.includes(k)));
    });
  }, []);
  const [recipes, setRecipes] = useState<DripRecipe[]>(() => cachedLedger()?.recipes ?? []);
  const [beanMetas, setBeanMetas] = useState<BeanMeta[]>(() => cachedLedger()?.beans ?? []);
  const [loading, setLoading] = useState(() => !cachedLedger());
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  // 테이스팅 노트 인라인 편집 상태 (원두 단위)
  const [tastingEdit, setTastingEdit] = useState<{ beanKey: string; bean: string; value: string } | null>(null);
  const [tastingSaving, setTastingSaving] = useState(false);
  // 이력 펼침 상태 — `${beanKey}:${brewType}` 키
  const [openHistory, setOpenHistory] = useState<Set<string>>(new Set());
  // 재고량 칩 → 퍼센트 선택 중인 원두·지점
  const [stockPicker, setStockPicker] = useState<{ beanKey: string; store: StoreId } | null>(null);
  // 지점별 그라인더 측정 프로파일 (분쇄도 지점 간 환산용)
  const [grinderProfiles, setGrinderProfiles] = useState<GrinderProfiles>(() => cachedLedger()?.grinderProfiles ?? {});
  // 얼라인먼트 이력 — 07-16 오프셋 폴백이 아직 유효한지 판정용 (실패해도 화면은 동작)
  const [alignments, setAlignments] = useState<AlignmentEvent[]>(() => cachedLedger()?.alignments ?? []);
  // 미설정 원두 삭제 진행 중인 beanKey
  const [deletingBean, setDeletingBean] = useState<string | null>(null);
  // 국가 탭 (recipes 모드) — '전체' · 국가명 · '그 외'
  const [selectedCountry, setSelectedCountry] = useState<string>(TAB_ALL);
  // 레시피 지점 — 태블릿 레시피 보드와 같은 기기 저장값을 공유(한 기기 = 한 매장)
  const [store, setStore] = useState<StoreId>('yangjae');
  useEffect(() => {
    const saved = localStorage.getItem('garden-board-store');
    if (saved === 'pangyo' || saved === 'yangjae') setStore(saved);
  }, []);
  // 공용 기기는 그 기기의 지점, 직원은 오늘 근무 지점으로 — 기기에 남은 선택보다 앞선다(lib/garden/home-store-client)
  useHomeStore(setStore);
  const pickStore = (id: string) => {
    setStore(id as StoreId);
    localStorage.setItem('garden-board-store', id);
    setDraft(null); // 다른 지점 레시피를 편집 중이면 닫는다 — 엉뚱한 지점에 저장되는 것 방지
  };
  // 보관함 펼침 (recipes 모드)
  const [archiveOpen, setArchiveOpen] = useState(false);
  // 되돌리기 — 판매가가 잘못됐으면 판매가 담당자에게 재검토를 요청 (beanKey 단위로 노트 입력창 하나만 연다)
  const [priceReviewOpenFor, setPriceReviewOpenFor] = useState<string | null>(null);
  const [priceReviewNote, setPriceReviewNote] = useState('');
  const [priceReviewSending, setPriceReviewSending] = useState(false);

  // 묶음 API 한 번(/api/garden-ledger) — 예전엔 발주·레시피·원두·그라인더·얼라인을 따로 5번 불러 가장 느린 응답을 기다렸다
  const refresh = async () => {
    try {
      const d = await loadLedger();
      setPurchases(d.purchases);
      setRecipes(d.recipes);
      setBeanMetas(d.beans);
      setGrinderProfiles(d.grinderProfiles);
      setAlignments(d.alignments);
    } catch {
      // 조회 실패 시 빈 화면이 "레시피 없음"으로 오해되지 않게 알린다
      toast('데이터를 불러오지 못했어요. 새로고침해 주세요.', 'error');
    }
    setLoading(false);
  };
  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reloadKey 가 바뀔 때만(새 발주 저장) 다시 불러온다
  }, [reloadKey]);

  // 줄 펼침의 '발주 기록' — 발주 건별 수령·카톡 발주·원두카드·삭제 (components/garden/LedgerOrders)
  const orders = useLedgerOrders({
    enabled: section === 'recipes',
    purchases,
    recipes,
    onChanged: (rec) => {
      setPurchases((prev) => prev.map((r) => (r.id === rec.id ? rec : r)));
      invalidateNavCounts(); // 메뉴 배지(미책정·미설정) 바로 다시 세기
    },
    onDeleted: (id) => {
      setPurchases((prev) => prev.filter((r) => r.id !== id));
      invalidateNavCounts();
    },
    receiveId,
  });

  // 줄 펼침의 '판매가' — 두 지점 가격·재료비율·책정·공유 (components/garden/LedgerPricing)
  const pricing = useLedgerPricing({
    enabled: section === 'recipes',
    purchases,
    recipes,
    onChanged: (rec) => {
      setPurchases((prev) => prev.map((r) => (r.id === rec.id ? rec : r)));
      invalidateNavCounts();
    },
  });

  const requestPriceReview = async (purchaseId: string) => {
    if (priceReviewSending) return;
    setPriceReviewSending(true);
    try {
      const res = await fetch('/api/purchases/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: purchaseId, target: 'price', note: priceReviewNote.trim() || undefined }),
      });
      const updated = await res.json();
      if (!res.ok) throw new Error(updated.error ?? '요청에 실패했어요.');
      setPurchases((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setPriceReviewOpenFor(null);
      setPriceReviewNote('');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setPriceReviewSending(false);
    }
  };

  // 원두별 최신 발주 기록 (표시명·책정 판매가 참조용)
  const storeOffsets = useStoreOffsets(); // 판교 가격 산식표 — 산식표에서 고치면 장부·카드 판매가가 바로 따라온다
  const latestByBean = useMemo(() => {
    const m = new Map<string, PurchaseRecord>();
    for (const r of purchases) {
      const k = beanKeyOf(r); // 발주분 단위 — 재발주분은 장부에서도 별도 줄(lib/garden/lots)
      const cur = m.get(k);
      if (!cur || r.createdAt.localeCompare(cur.createdAt) > 0) m.set(k, r);
    }
    return m;
  }, [purchases]);

  // 선택 지점 레시피 — 판교에 아직 없는 슬롯은 양재천 레시피로 대신 보여준다(fallbackIds)
  const storeView = useMemo(() => recipesForStore(recipes, store), [recipes, store]);
  const fallbackIds = useMemo(
    () => new Set(storeView.filter((x) => x.fallback).map((x) => x.recipe.id ?? '')),
    [storeView]
  );
  const isFallback = (r: DripRecipe) => fallbackIds.has(r.id ?? '');

  // 레시피가 하나라도 있는 원두 — ICE/HOT 슬롯으로 묶고 최신 업데이트순
  const beanGroups = useMemo(() => {
    const m = new Map<string, BeanGroup>();
    for (const { recipe: r } of storeView) {
      const g = m.get(r.beanKey) ?? { beanKey: r.beanKey, bean: r.bean, ice: null, hot: null, latestUpdate: '' };
      g[btOf(r)] = r;
      if (r.updatedAt.localeCompare(g.latestUpdate) > 0) {
        g.latestUpdate = r.updatedAt;
        g.bean = r.bean;
      }
      m.set(r.beanKey, g);
    }
    return Array.from(m.values()).sort((a, b) => b.latestUpdate.localeCompare(a.latestUpdate));
  }, [storeView]);

  // 테이스팅 노트 — 레시피에서 직접 쓴 노트(garden-beans)가 우선, 없으면 발주 때 입력한 노트를 그대로 쓴다
  // (2026-10-31 대표 지시: 발주 노트를 레시피에서 다시 입력하지 않게). 발주 노트는 원두별 가장 최근 입력분.
  const tastingByBean = useMemo(() => {
    const m = new Map<string, string>();
    const at = new Map<string, string>();
    for (const r of purchases) {
      const t = r.tastingNotes?.trim();
      if (!t) continue;
      const k = beanKeyOf(r);
      if (!at.has(k) || r.createdAt.localeCompare(at.get(k)!) > 0) {
        at.set(k, r.createdAt);
        m.set(k, t);
      }
    }
    for (const b of beanMetas) m.set(b.beanKey, resolveTasting(b, m.get(b.beanKey)));
    return m;
  }, [beanMetas, purchases]);
  // 지점별 재고량 — stockByStore 우선, 구버전 소진 기록은 0%/100%로 해석
  const metaByBean = useMemo(() => new Map(beanMetas.map((b) => [b.beanKey, b])), [beanMetas]);
  const stockOfBean = (beanKey: string, storeId: StoreId) => stockOf(metaByBean.get(beanKey), storeId);

  // 보관 여부 — 보관 이후 같은 원두 발주가 새로 들어왔으면 자동 해제로 본다
  const isArchived = (beanKey: string) => isBeanArchived(metaByBean.get(beanKey), latestByBean.get(beanKey));
  const [activeGroups, archivedGroups] = useMemo(
    () => [beanGroups.filter((g) => !isArchived(g.beanKey)), beanGroups.filter((g) => isArchived(g.beanKey))],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- isArchived 는 metaByBean·latestByBean 만 참조
    [beanGroups, metaByBean, latestByBean]
  );

  // 레시피 분쇄도(양재천 EK43 기준) → 판교 EK43 표기 — 피팅 준비 시 확정값,
  // 아니면 2026-07-16 실측 오프셋 기반 잠정 범위(*)로 폴백.
  // 오프셋 측정일 이후 얼라인이 있으면 낡은 범위 대신 '재측정 필요'를 표시한다.
  const latestAligns = useMemo(
    () => ({
      yangjae: latestAlignmentDate(alignments, 'yangjae'),
      pangyo: latestAlignmentDate(alignments, 'pangyo'),
    }),
    [alignments]
  );
  const pangyoMeshText = (mesh: number | null | undefined) => {
    if (mesh == null) return null;
    const p = pangyoDialText(grinderProfiles, mesh, latestAligns);
    if (!p) return null;
    if (p.stale) return '재측정 필요';
    return `${p.text}${p.provisional ? '*' : ''}`;
  };


  // 발주 기록엔 있지만 레시피가 하나도 없는 원두
  const unsetBeans = useMemo(() => {
    const has = new Set(recipes.map((r) => r.beanKey));
    // 아카이브한 원두(재발주 전)는 제외 — 아카이브에서 레시피를 지워도 미설정으로 되살아나지 않게
    return Array.from(latestByBean.entries())
      .filter(([k, rec]) => !has.has(k) && !isBeanArchived(metaByBean.get(k), rec))
      .map(([, rec]) => rec)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [latestByBean, recipes, metaByBean]);

  // 레시피 목록 행 (recipes 모드, 2026-11-03 시안 C3) — 국가 묶음 없이 전체 나열.
  // 레시피 없는 원두(새 발주)도 같은 목록에 '레시피 설정 필요'로 넣는다. 정렬: 설정 필요 먼저 → 최신 발주순.
  // 재료비는 카드와 같은 산식(최신 발주가 g당 원가 × 레시피 도징량), 판매가는 책정가(VAT 포함 소비자가) 그대로.
  const ledgerRows = useMemo<LedgerRow[]>(() => {
    const slotOf = (r: DripRecipe | null, latest: PurchaseRecord | undefined): LedgerSlot | null =>
      r && {
        ratio: ratioOf(r.doseG, r.waterG),
        doseG: r.doseG,
        waterG: r.waterG,
        tempC: r.tempC,
        grind: r.grindMesh != null ? meshFmt(r.grindMesh) : r.grind || null,
        totalTime: r.totalTime,
        cost: latest && r.doseG != null ? costPerCup(latest.purchasePrice, { ...latest.settings, doseG: r.doseG }) : null,
        fallback: isFallback(r),
      };
    const rowOf = (beanKey: string, bean: string, g: BeanGroup | null): LedgerRow => {
      const latest = latestByBean.get(beanKey);
      return {
        beanKey,
        bean,
        country: countryOf(bean),
        roastery: latest?.roastery,
        orderDate: latest ? latest.orderDate ?? latest.createdAt : null,
        roast: roastInfo(latest),
        // 판매가는 선택 지점 기준 — 양재천 책정가에 산식표의 지점 차액을 더한 값 (lib/garden/store-price)
        price: isInternal(latest) ? null : storePrice(latest?.chosenPrice, store, storeOffsets), // 내부 소진용은 판매가 없음
        priceNote: isInternal(latest) ? null : storePriceNote(latest?.chosenPrice, store, storeOffsets),
        purchaseId: latest?.id ?? null,
        // 미책정 — 예전 판매가 설정 화면에서 X로 숨겨 둔 기록은 표시하지 않는다
        priceNeeded: !!latest && needsPrice(latest), // 선물 원두 제외
        base: latest
          ? (() => {
              const doseG = baseDoseG(g?.ice?.doseG, g?.hot?.doseG);
              return { doseG, cost: costPerCup(latest.purchasePrice, { ...latest.settings, doseG }) };
            })()
          : null,
        buy: latest ? { capacityG: Number(latest.settings?.capacityG) || 0, price: Number(latest.purchasePrice) || 0, vatIncluded: !!latest.settings?.vatIncluded } : null,
        ice: slotOf(g?.ice ?? null, latest),
        hot: slotOf(g?.hot ?? null, latest),
        hasRecipe: !!g,
        waiting: !!metaByBean.get(beanKey)?.waitingStores?.includes(store),
      };
    };
    const rows = [
      ...activeGroups.map((g) => rowOf(g.beanKey, g.bean, g)),
      ...unsetBeans.map((rec) => rowOf(beanKeyOf(rec), rec.bean, null)),
    ];
    const need = (r: LedgerRow) => (!r.ice || !r.hot || r.priceNeeded ? 1 : 0);
    return rows.sort((a, b) => need(b) - need(a) || (b.orderDate ?? '').localeCompare(a.orderDate ?? ''));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- isFallback 는 fallbackIds 만 참조
  }, [activeGroups, unsetBeans, latestByBean, fallbackIds, store, storeOffsets, metaByBean]);
  // 국가 탭 — 아카이브와 같은 규칙(2종 이상 다룬 국가만 따로, 나머지는 「그 외」, 한 줄에 안 들어가면 기준을 올린다)
  const ledgerCountryList = useMemo(() => ledgerRows.map((r) => r.country), [ledgerRows]);
  const { tabs: ledgerTabs, listed: ledgerListed, rowRef: ledgerTabsRef } = useCountryTabs(ledgerCountryList);
  const ledgerTab = ledgerTabs.some((t) => t.id === selectedCountry) ? selectedCountry : TAB_ALL;

  // 미설정 원두 목록에서 제거 — 최신 건만 지우면 이전 발주가 다시 노출되므로 해당 원두 기록 전체 삭제
  const deleteUnsetBean = async (rec: PurchaseRecord) => {
    const k = beanKeyOf(rec);
    const targets = purchases.filter((r) => beanKeyOf(r) === k);
    if (!window.confirm(`'${rec.bean}' 발주 기록 ${targets.length}건을 삭제할까요?`)) return;
    setDeletingBean(k);
    try {
      // 서버가 blob 전체를 읽고 다시 쓰는 구조라 병렬 삭제는 유실 위험 — 순차 실행
      for (const r of targets) {
        await fetch('/api/purchases', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: r.id }),
        });
      }
      invalidateNavCounts();
      await refresh();
    } finally {
      setDeletingBean(null);
    }
  };

  // 미설정 원두의 "레시피 설정" — HOT 편집을 열고, 저장하면 같은 원두의 ICE 편집이 자동으로 이어진다
  const [chainIceFor, setChainIceFor] = useState<string | null>(null);
  const startUnsetSetup = (beanKey: string, bean: string) => {
    // openEditor가 이전 연결 플래그를 지우므로, 연 뒤에 설정해야 이번 연결이 살아남는다
    openEditor(beanKey, bean, 'hot');
    setChainIceFor(beanKey);
  };

  // 새 레시피 기본값 — 같은 지점·타입 최근 20개 레시피의 최빈값(2026-11-01). 항목이 비면 매장 기준 프리셋 값 유지.
  // 판교 레시피가 아직 없으면 양재천 최근값을 쓰되 분쇄도는 판교 다이얼로 환산(환산 불가면 프리셋).
  const defaultDraft = (beanKey: string, bean: string, brewType: BrewType, st: StoreId): Draft => {
    const base = presetDraft(beanKey, bean, brewType, st);
    let d = recentDefaults(recipes, brewType, st);
    let grind = d?.grindMesh ?? null;
    if (!d && st === 'pangyo') {
      d = recentDefaults(recipes, brewType, 'yangjae');
      grind = d?.grindMesh != null ? convertDial(grinderProfiles, 'yangjae', 'pangyo', d.grindMesh) : null;
    }
    if (!d) return base;
    return {
      ...base,
      presetId: '', // 프리셋이 아니라 최근 레시피 기준
      doseG: d.doseG != null ? String(d.doseG) : base.doseG,
      tempC: d.tempC != null ? String(d.tempC) : base.tempC,
      grindMesh: grind != null ? meshFmt(grind) : base.grindMesh,
      totalTime: d.totalTime ?? base.totalTime,
      pours: d.pours ?? base.pours,
    };
  };

  // 편집 열기 — 기존 레시피가 있으면 불러오고, 없으면 최근 레시피 기준 기본값으로 시작
  const openEditor = (beanKey: string, bean: string, brewType: BrewType) => {
    // 다른 편집을 열면 이전 HOT→ICE 연결은 무효 — 남아 있으면 나중에 엉뚱한 ICE 편집이 이어진다
    setChainIceFor(null);
    const existing = recipes.find((r) => sameRecipeSlot(r, beanKey, brewType, store));
    // 판교 레시피가 아직 없으면 양재천 레시피를 바탕으로 판교 레시피를 새로 만든다 — 분쇄도는 판교 값(보정 > 확정 환산)
    const yangjae = store === 'pangyo' && !existing ? recipes.find((r) => sameRecipeSlot(r, beanKey, brewType, 'yangjae')) : undefined;
    let base: Draft;
    if (existing) base = draftFromRecipe(existing);
    else if (yangjae) {
      const pg = yangjae.pangyoMesh ?? (yangjae.grindMesh != null ? convertDial(grinderProfiles, 'yangjae', 'pangyo', yangjae.grindMesh) : null);
      base = { ...draftFromRecipe(yangjae), store: 'pangyo', grindMesh: pg != null ? meshFmt(pg) : '' };
    } else {
      // 재발주분 — 이전 발주분의 레시피를 시작값으로(저장 전까지는 '레시피 없음'으로 남는다, 2026-11-29)
      const prev = previousLotRecipe(recipes, beanKey, brewType, store);
      if (prev) {
        const r = prev.recipe;
        const pg = r.pangyoMesh ?? (r.grindMesh != null ? convertDial(grinderProfiles, 'yangjae', 'pangyo', r.grindMesh) : null);
        base = { ...draftFromRecipe(r), beanKey, bean, store, ...(prev.fallback ? { grindMesh: pg != null ? meshFmt(pg) : '' } : {}) };
      } else base = defaultDraft(beanKey, bean, brewType, store);
    }
    setDraft({ ...base, tasting: tastingByBean.get(beanKey) ?? '' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // 이력 스냅샷을 편집 폼에 불러오기 — 저장을 눌러야 실제 복원됨
  const restoreSnapshot = (beanKey: string, bean: string, brewType: BrewType, s: DripRecipeSnapshot) => {
    setChainIceFor(null);
    const base = draftFromRecipe({
      beanKey,
      bean,
      brewType,
      doseG: s.doseG,
      waterG: s.waterG,
      pours: s.pours,
      bypassG: s.bypassG,
      tempC: s.tempC,
      grind: s.grind,
      grindMesh: s.grindMesh,
      totalTime: s.totalTime,
      notes: s.notes,
      presetId: s.presetId,
      updatedAt: s.updatedAt,
      updatedBy: s.updatedBy,
    });
    setDraft({ ...base, store, tasting: tastingByBean.get(beanKey) ?? '' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleHistory = (key: string) =>
    setOpenHistory((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  // 저장한 테이스팅 노트를 화면 값에 바로 반영 (서버 저장 규칙과 같게 — 직접 편집한 노트로 표시)
  const applyTasting = (beanKey: string, bean: string, tasting: string) =>
    setBeanMetas((ms) =>
      ms.some((m) => m.beanKey === beanKey)
        ? ms.map((m) => (m.beanKey === beanKey ? { ...m, tasting, tastingEdited: true } : m))
        : [...ms, { beanKey, bean, tasting, tastingEdited: true, updatedAt: new Date().toISOString() }]
    );

  // 테이스팅 노트 저장 (비우면 삭제)
  const saveTasting = async () => {
    if (!tastingEdit || tastingSaving) return;
    setTastingSaving(true);
    const res = await fetch('/api/garden-beans', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ beanKey: tastingEdit.beanKey, bean: tastingEdit.bean, tasting: tastingEdit.value }),
    }).catch(() => null);
    if (!res?.ok) {
      // 실패 시 편집창을 닫지 않는다 — 입력값 유실 방지
      toast('테이스팅 노트 저장에 실패했어요. 다시 시도해 주세요.', 'error');
      setTastingSaving(false);
      return;
    }
    // 화면에 먼저 반영하고 닫는다 — 전체 재조회를 기다리지 않는다(뒤에서 조용히 맞춘다)
    applyTasting(tastingEdit.beanKey, tastingEdit.bean, tastingEdit.value.trim());
    setTastingEdit(null);
    setTastingSaving(false);
    refresh();
  };

  // 지점 재고량 저장 — 한 지점만 병합 업데이트
  const setStock = async (beanKey: string, bean: string, storeId: StoreId, pct: number) => {
    setStockPicker(null);
    const res = await fetch('/api/garden-beans', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ beanKey, bean, stockByStore: { [storeId]: pct } }),
    }).catch(() => null);
    if (!res?.ok) {
      toast('재고량 저장에 실패했어요. 다시 시도해 주세요.', 'error');
      return;
    }
    refresh();
  };

  // 보관/해제 — 낙관적 반영, 실패 시 되돌림. 레시피·이력은 그대로 두고 레시피 탭에서만 뺀다
  // 판매 대기 / 판매 시작 — 선택한 지점만(레시피 보드와 같은 저장값). 낙관적 반영, 실패 시 되돌림
  const setWaiting = async (beanKey: string, bean: string, on: boolean) => {
    const prev = beanMetas;
    const toggle = (list: StoreId[] = []) => (on ? Array.from(new Set([...list, store])) : list.filter((x) => x !== store));
    setBeanMetas((ms) =>
      ms.some((m) => m.beanKey === beanKey)
        ? ms.map((m) => (m.beanKey === beanKey ? { ...m, waitingStores: toggle(m.waitingStores) } : m))
        : [...ms, { beanKey, bean, tasting: '', waitingStores: toggle(), updatedAt: new Date().toISOString() }]
    );
    const res = await fetch('/api/garden-beans', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ beanKey, bean, waiting: { store, on } }),
    }).catch(() => null);
    if (!res?.ok) {
      setBeanMetas(prev);
      toast('저장하지 못했어요. 다시 시도해 주세요.', 'error');
    }
  };

  const setArchived = async (beanKey: string, bean: string, archived: boolean) => {
    const prev = beanMetas;
    const at = archived ? new Date().toISOString() : null;
    setBeanMetas((ms) =>
      ms.some((m) => m.beanKey === beanKey)
        ? ms.map((m) => (m.beanKey === beanKey ? { ...m, archivedAt: at } : m))
        : [...ms, { beanKey, bean, tasting: '', archivedAt: at, updatedAt: at ?? '' }]
    );
    const res = await fetch('/api/garden-beans', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ beanKey, bean, archived }),
    }).catch(() => null);
    if (!res?.ok) {
      setBeanMetas(prev);
      toast(archived ? '보관에 실패했어요. 다시 시도해 주세요.' : '보관 해제에 실패했어요. 다시 시도해 주세요.', 'error');
    }
  };

  const saveDraft = async () => {
    if (!draft || saving) return;
    setSaving(true);
    const num = (s: string) => {
      const n = Number(s);
      return s && Number.isFinite(n) && n > 0 ? n : null;
    };
    const waterG = draft.pours.reduce((a, s) => a + s.water, 0);
    const saveRes = await fetch('/api/garden-recipes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        beanKey: draft.beanKey,
        brewType: draft.brewType,
        store: draft.store,
        bean: draft.bean,
        doseG: num(draft.doseG),
        waterG: waterG > 0 ? waterG : null,
        pours: draft.pours,
        bypassG: draft.bypassG,
        tempC: num(draft.tempC),
        grind: '',
        grindMesh: num(draft.grindMesh),
        totalTime: draft.totalTime,
        notes: draft.notes.trim(),
        presetId: draft.presetId || null,
      }),
    }).catch(() => null);
    // 저장 실패 시 편집창을 닫지 않는다 — 입력값 유실 방지
    if (!saveRes?.ok) {
      toast('레시피 저장에 실패했어요. 다시 시도해 주세요.', 'error');
      setSaving(false);
      return;
    }
    // 테이스팅 노트는 원두 공통 — 값이 바뀐 경우에만 별도 업서트
    if (draft.tasting.trim() !== (tastingByBean.get(draft.beanKey) ?? '')) {
      const tRes = await fetch('/api/garden-beans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ beanKey: draft.beanKey, bean: draft.bean, tasting: draft.tasting }),
      }).catch(() => null);
      if (!tRes?.ok) toast('레시피는 저장됐지만 테이스팅 노트 저장에 실패했어요.', 'error');
      else applyTasting(draft.beanKey, draft.bean, draft.tasting.trim());
    }
    // 저장된 레시피(서버 응답)를 화면에 바로 반영하고 닫는다 — 전체 재조회(수 초)를 기다리지 않고 뒤에서 조용히 맞춘다
    invalidateNavCounts(); // 레시피 미설정 배지 바로 다시 세기
    const saved = (await saveRes.json().catch(() => null)) as DripRecipe | null;
    if (saved?.beanKey) {
      setRecipes((rs) => [...rs.filter((r) => !sameRecipeSlot(r, saved.beanKey, btOf(saved), draft.store)), saved]);
      refresh();
    } else {
      await refresh();
    }
    // 미설정 원두에서 시작한 경우 HOT 저장 후 같은 원두의 ICE 편집으로 자동 전환
    if (draft.brewType === 'hot' && chainIceFor === draft.beanKey) {
      setChainIceFor(null);
      setDraft({ ...defaultDraft(draft.beanKey, draft.bean, 'ice', draft.store), tasting: draft.tasting });
      setSaving(false);
      toast('HOT 레시피 저장 완료 — 이어서 ICE 레시피를 설정하세요.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setDraft(null);
    setSaving(false);
    toast('레시피를 저장했어요.');
  };

  // 낙관적 삭제 — 화면에서 먼저 빼고, 서버 실패 시 되돌린다 (서버 왕복 + 전체 재조회로 ~3초 걸리던 대기 제거)
  const deleteRecipe = async (beanKey: string, brewType: BrewType) => {
    const prev = recipes;
    setRecipes((rs) => rs.filter((r) => !sameRecipeSlot(r, beanKey, brewType, store)));
    const res = await fetch('/api/garden-recipes', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ beanKey, brewType, store }),
    }).catch(() => null);
    if (!res?.ok) {
      setRecipes(prev);
      toast('레시피 삭제에 실패했어요. 다시 시도해 주세요.', 'error');
    } else invalidateNavCounts();
  };

  const setD = (key: keyof Draft, v: string) => setDraft((d) => (d ? { ...d, [key]: v } : d));

  // 매장 기준 레시피로 초기화 (현재 타입 기준)
  const resetToHouse = () =>
    setDraft((d) => (d ? { ...defaultDraft(d.beanKey, d.bean, d.brewType, d.store), tasting: d.tasting } : d));

  // 분쇄도 ±0.1(‹ ›) · ±0.5(« ») — 미설정이면 타입별 매장 기준값에서 시작
  const adjMesh = (delta: number) =>
    setDraft((d) => {
      if (!d) return d;
      const cur = Number(d.grindMesh);
      const base = d.grindMesh && Number.isFinite(cur) ? cur : d.brewType === 'ice' ? 6.5 : 7;
      const next = Math.min(MESH_MAX, Math.max(MESH_MIN, Math.round((base + (d.grindMesh ? delta : 0)) * 10) / 10));
      return { ...d, grindMesh: meshFmt(next) };
    });

  // ---- 푸어링 단계 조작 ----
  const setPour = (i: number, water: number) =>
    setDraft((d) => {
      if (!d) return d;
      const pours = d.pours.map((s, j) => (j === i ? { ...s, water } : s));
      return { ...d, pours };
    });
  const addPour = () =>
    setDraft((d) => {
      if (!d) return d;
      // 총 추출량은 그대로 — 뜸 뒤 물량을 한 번 더 나눈다. 뜸이 없거나 비어 있으면 예전처럼 한 단계 덧붙임
      const resplit = d.pours.length > 1 ? withPourDelta(d.pours, 1, parseTime(d.totalTime)) : null;
      if (resplit) return { ...d, pours: resplit };
      const label = d.pours.length === 0 ? '뜸' : `${d.pours.length}차`;
      return { ...d, pours: [...d.pours, { water: 40, label }] };
    });
  // 총 추출량 선택 — 뜸을 뺀 나머지를 현재 푸어링 횟수대로 5g 단위로 나눈다
  const setTotalWater = (total: number) => setDraft((d) => (d ? { ...d, pours: withTotalWater(d.pours, total) } : d));
  // 푸어링 횟수(뜸 제외) 전환 — 뜸·총 물량은 유지하고 뜸 뒤 물량만 다시 나눈다
  const setPourCount = (n: number) =>
    setDraft((d) => (d && pourCountOf(d.pours) !== n ? { ...d, pours: withPourCount(d.pours, n, parseTime(d.totalTime)) } : d));
  // 차수 삭제 — 총 추출량은 그대로 두고 남은 횟수에 다시 나눈다. 뜸 삭제·마지막 한 차수 삭제는 그 단계만 뺀다(총량 감소)
  const removePour = (i: number) =>
    setDraft((d) => {
      if (!d) return d;
      const resplit = i > 0 ? withPourDelta(d.pours, -1, parseTime(d.totalTime)) : null;
      return { ...d, pours: resplit ?? d.pours.filter((_, j) => j !== i) };
    });

  const draftWater = draft ? draft.pours.reduce((a, s) => a + s.water, 0) : 0;

  // − / + 스테퍼 한 개 분량의 props — 범위·단위는 태블릿 '바로 수정' 탭과 같은 QUICK_FIELDS
  const stepProps = (k: QuickField, cur: number | null, set: (n: number) => void) => {
    const f = QUICK_FIELDS[k];
    const to = (dir: 1 | -1) => stepValue(cur, dir * f.step, f);
    return {
      label: f.label,
      text: cur != null ? f.show(cur) : '—',
      minusOff: to(-1) === cur,
      plusOff: to(1) === cur,
      onStep: (dir: 1 | -1) => {
        const n = to(dir);
        if (n != null && n !== cur) set(n);
      },
    };
  };
  const meshCur = draft?.grindMesh && Number.isFinite(Number(draft.grindMesh)) ? Number(draft.grindMesh) : null;

  // 원두 카드 한 장
  // sideBySide — 레시피 목록 펼침 전용: 가로 두 칸(좁으면 세로로 접힘). 아카이브는 세로 카드 유지
  const renderBeanCard = (g: BeanGroup, sideBySide = false) => {
    const latest = latestByBean.get(g.beanKey);
    const sellPrice = isInternal(latest) ? null : storePrice(latest?.chosenPrice, store, storeOffsets); // 선택 지점 판매가(판교 = 양재천 − 산식표 차액)
    const roast = roastInfo(latest);
    return (
      // 2026-11-24 디자인 개선: 미색 면 없이 흰 바탕. 장부 펼침(sideBySide)은 틀 없이 HOT·ICE 칸만 그림자로 띄우고,
      // 아카이브 카드는 카드 하나를 띄운다(머리띠의 테이스팅 노트 색 그라데이션은 아카이브에만 남긴다)
      <div
        key={g.beanKey}
        className={sideBySide ? '' : 'fc-lift'}
        style={{ display: 'flex', flexDirection: 'column', minWidth: 0, overflow: sideBySide ? 'visible' : 'hidden' }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            padding: sideBySide ? 0 : '10px 16px',
            backgroundImage: sideBySide ? undefined : flavorGradient(tastingByBean.get(g.beanKey) ?? '') ?? undefined,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ display: 'flex', alignItems: 'baseline', gap: 6, minWidth: 0 }}>
              {/* 장부 펼침에서는 바로 위 줄에 원두명이 있어 생략 */}
              {!sideBySide && (
                <span className="text-title font-medium text-foreground" style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {g.bean}
                </span>
              )}
              {/* 로스팅일 기준 경과일(2026-11-03) — 미기재면 발주일+1 추정(~). 숙성 중·지남은 경고색, 판매는 막지 않는다 */}
              {roast && (
                <span
                  className={`tabular rounded-sm text-caption ${restClass[restStage(roast.days)]}`}
                  style={{ flexShrink: 0, padding: '0 5px' }}
                  title={restTitle(roast)}
                >
                  {roast.estimated ? '~' : ''}D+{roast.days}
                  {restStage(roast.days) === 'resting' ? ' 디게싱 중' : ''}
                </span>
              )}
              {/* 판매 대기 — 선택한 지점에서 레시피는 있지만 아직 판매 전. 레시피 보드에서 빠지고 '대기' 목록으로 */}
              {(() => {
                const waiting = !!metaByBean.get(g.beanKey)?.waitingStores?.includes(store);
                return (
                  <button
                    onClick={() => setWaiting(g.beanKey, g.bean, !waiting)}
                    className={`text-caption ${waiting ? 'text-foreground underline' : 'text-muted-foreground hover:text-foreground'}`}
                    style={{ ...ghostBtn, flexShrink: 0 }}
                    title={waiting ? `${STORES.find((x) => x.id === store)?.short} 판매 시작 — 필터커피 라인업에 올라가요` : `${STORES.find((x) => x.id === store)?.short} 판매 대기 — 필터커피 라인업 아래 '대기 중'으로 내려가요`}
                  >
                    {waiting ? '대기 중 · 판매 시작' : '대기'}
                  </button>
                );
              })()}
              {/* 보관 — 소진된 원두를 지우지 않고 보관함으로 */}
              {(() => {
                const archived = isArchived(g.beanKey);
                return (
                  <button
                    onClick={() => setArchived(g.beanKey, g.bean, !archived)}
                    className="text-caption text-muted-foreground hover:text-foreground"
                    style={{ ...ghostBtn, flexShrink: 0 }}
                    title={archived ? '레시피 탭으로 되돌리기' : '레시피 탭에서 빼고 필터 커피 아카이브로 (레시피·이력 유지)'}
                  >
                    {archived ? '보관 해제' : '보관'}
                  </button>
                );
              })()}
            </span>
            {SHOW_STOCK_CHIPS && (
            <span style={{ display: 'flex', alignItems: 'baseline', gap: 6, flexShrink: 0, flexWrap: 'wrap' }}>
              {/* 지점별 재고량 칩 — 누르면 100~0% 선택. 20% 이하 주의 — 파스텔 칸(2026-12-12 디자인 시스템 v2 D5) */}
              {STORES.map((s) => {
                const pct = stockOfBean(g.beanKey, s.id);
                const low = pct <= 20;
                if (stockPicker?.beanKey === g.beanKey && stockPicker.store === s.id) {
                  return (
                    <span key={s.id} style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
                      <span className="text-caption text-muted-foreground">{s.short}</span>
                      {STOCK_LEVELS.map((lv) => (
                        <button
                          key={lv}
                          onClick={() => setStock(g.beanKey, g.bean, s.id, lv)}
                          className={`rounded-full border text-caption tabular ${
                            lv === pct
                              ? 'border-foreground text-foreground'
                              : lv <= 20
                              ? 'border-transparent bg-tone-warn/60 text-foreground'
                              : 'border-border text-muted-foreground hover:text-foreground'
                          }`}
                          style={{ ...ghostBtn, padding: '1px 5px' }}
                          title={`${s.label} 재고 ${lv}%`}
                        >
                          {lv}%
                        </button>
                      ))}
                      <button
                        onClick={() => setStockPicker(null)}
                        className="text-muted-foreground hover:text-foreground"
                        style={{ ...ghostBtn, fontSize: 12 }}
                        title="취소"
                      >
                        ×
                      </button>
                    </span>
                  );
                }
                return (
                  <button
                    key={s.id}
                    onClick={() => setStockPicker({ beanKey: g.beanKey, store: s.id })}
                    className={`rounded-full border text-caption tabular ${
                      low ? 'border-transparent bg-tone-warn/60 text-foreground' : 'border-border text-foreground hover:bg-accent'
                    }`}
                    style={{ ...ghostBtn, padding: '1px 8px' }}
                    title={`${s.label} 재고량 변경`}
                  >
                    {s.short} {pct}%
                  </button>
                );
              })}
            </span>
            )}
          </div>
          {/* 테이스팅 노트(좌) + 판매가/재료비율(우) */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              {tastingEdit?.beanKey === g.beanKey ? (
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input
                    type="text"
                    value={tastingEdit.value}
                    onChange={(e) => setTastingEdit((t) => (t ? { ...t, value: e.target.value } : t))}
                    onKeyDown={(e) => e.key === 'Enter' && saveTasting()}
                    placeholder="예: 자두 · 홍차 · 긴 단맛"
                    className="ta-input w-full"
                    style={{ height: 30, fontSize: 12 }}
                    autoFocus
                  />
                  <button onClick={saveTasting} disabled={tastingSaving} className="ta-btn" style={{ height: 30, paddingLeft: 10, paddingRight: 10, fontSize: 12, flexShrink: 0 }}>
                    {tastingSaving ? '…' : '저장'}
                  </button>
                  <button
                    onClick={() => setTastingEdit(null)}
                    className="text-muted-foreground hover:text-foreground"
                    style={{ ...ghostBtn, fontSize: 12, flexShrink: 0 }}
                  >
                    ×
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setTastingEdit({ beanKey: g.beanKey, bean: g.bean, value: tastingByBean.get(g.beanKey) ?? '' })}
                  className={`text-caption ${tastingByBean.get(g.beanKey) ? 'text-muted-foreground hover:text-foreground' : 'text-muted-foreground/60 hover:text-foreground'}`}
                  style={{ ...ghostBtn, textAlign: 'left' }}
                  title="테이스팅 노트 편집"
                >
                  {tastingByBean.get(g.beanKey) || '+ 테이스팅 노트'}
                </button>
              )}
            </div>
            {/* 장부 펼침에서는 위 '판매가' 블록에 같은 값이 있어 생략 */}
            {!sideBySide && latest && sellPrice != null && sellPrice > 0 && (
              // 선택 지점 판매가 / 재료비율(그 지점 레시피 도징 기준 잔당 재료비 ÷ 판매가)
              <span className="tabular text-body text-muted-foreground" style={{ flexShrink: 0 }}>
                {won(sellPrice)} / {Math.round((currentCost(recipes, latest, store) / sellPrice) * 100)}%
              </span>
            )}
          </div>
          {/* 되돌리기 — 원두카드 담당자가 이 레시피를 되돌렸으면 배지로, 이 레시피의 판매가가
              잘못됐으면 판매가 담당자에게 되돌리기 요청 */}
          {latest && (latest.recipeReview || latest.chosenPrice != null) && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {latest.recipeReview && (
                <p className="text-caption ta-tone-bad" style={{ margin: 0 }}>
                  ⚠ 원두카드 담당자가 레시피 재검토를 요청했어요 · {fmtDate(latest.recipeReview.at)}
                  {latest.recipeReview.note ? ` · ${latest.recipeReview.note}` : ''}
                </p>
              )}
              {latest.chosenPrice != null &&
                (latest.priceReview ? (
                  <p className="text-caption text-muted-foreground" style={{ margin: 0 }}>
                    판매가 재검토 요청됨 · {fmtDate(latest.priceReview.at)}
                    {latest.priceReview.note ? ` · ${latest.priceReview.note}` : ''}
                  </p>
                ) : priceReviewOpenFor === g.beanKey ? (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <input
                      value={priceReviewNote}
                      onChange={(e) => setPriceReviewNote(e.target.value)}
                      placeholder="사유 (선택)"
                      className="ta-input"
                      style={{ flex: '1 1 160px', minWidth: 0, height: 28, fontSize: 12 }}
                    />
                    <button
                      onClick={() => requestPriceReview(latest.id)}
                      disabled={priceReviewSending}
                      className="ta-btn-primary"
                      style={{ height: 28, paddingLeft: 8, paddingRight: 8, fontSize: 12 }}
                    >
                      {priceReviewSending ? '…' : '요청'}
                    </button>
                    <button
                      onClick={() => setPriceReviewOpenFor(null)}
                      className="text-muted-foreground hover:text-foreground"
                      style={{ ...ghostBtn, fontSize: 12 }}
                    >
                      취소
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => {
                      setPriceReviewOpenFor(g.beanKey);
                      setPriceReviewNote('');
                    }}
                    className="text-caption text-muted-foreground hover:text-foreground"
                    style={{ ...ghostBtn, textAlign: 'left' }}
                  >
                    판매가 재검토 요청 (되돌리기)
                  </button>
                ))}
            </div>
          )}
        </div>

        <div
          style={
            sideBySide
              ? { padding: '14px 0 0', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16, alignItems: 'start' }
              : { padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }
          }
        >
          {BREW_TYPES.map((bt, idx) => {
            const r = g[bt];
            // 이 레시피 도징량 기준 잔당 재료비 (최신 발주가의 g당 원가 × 도징)
            const matCost =
              r && r.doseG != null && latest
                ? costPerCup(latest.purchasePrice, { ...latest.settings, doseG: r.doseG })
                : null;
            return (
              <div
                key={bt}
                className={sideBySide ? 'fc-lift text-body' : idx > 0 ? 'fc-shade-t' : ''}
                style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0, fontSize: sideBySide ? undefined : 13, padding: sideBySide ? '16px 18px' : idx > 0 ? '12px 0 0' : 0 }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                    <BrewBadge bt={bt} />
                    {r && ratioOf(r.doseG, r.waterG) && (
                      <span className="tabular text-body text-foreground">{ratioOf(r.doseG, r.waterG)}</span>
                    )}
                  </span>
                  {r ? (
                    <span style={{ display: 'flex', gap: 10, flexShrink: 0 }}>
                      <button
                        onClick={() => openEditor(g.beanKey, g.bean, bt)}
                        className="text-caption text-muted-foreground hover:text-foreground"
                        style={ghostBtn}
                      >
                        수정
                      </button>
                      {/* 양재천 레시피를 대신 보여주는 중이면 삭제 숨김 — 판교 화면에서 양재천 레시피가 지워지지 않게 */}
                      {!isFallback(r) && (
                        <button
                          onClick={() => deleteRecipe(g.beanKey, bt)}
                          className="text-caption text-muted-foreground hover:text-foreground"
                          style={ghostBtn}
                        >
                          삭제
                        </button>
                      )}
                    </span>
                  ) : (
                    <button
                      onClick={() => openEditor(g.beanKey, g.bean, bt)}
                      className="ta-btn"
                      style={{ height: 26, paddingLeft: 10, paddingRight: 10, fontSize: 12, flexShrink: 0 }}
                    >
                      {btLabel(bt)} 레시피 설정
                    </button>
                  )}
                </div>

                {r && isFallback(r) && (
                  <p className="text-caption text-muted-foreground" style={{ margin: 0 }}>
                    판교 레시피가 아직 없어 양재천 레시피를 보여줘요 — 「수정」하면 판교 레시피가 따로 생겨요
                  </p>
                )}

                {r && (
                  <>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                      <SpecRow label="도징량" value={r.doseG != null ? `${r.doseG}g` : null} />
                      <SpecRow label="총 물량" value={r.waterG != null ? `${r.waterG}g` : null} />
                      {bypassOf(r) > 0 && <SpecRow label="가수 (추출 후)" value={bypassText(bypassOf(r))} />}
                      <SpecRow label="물 온도" value={r.tempC != null ? `${r.tempC}°C` : null} />
                      {r.grindMesh != null ? (
                        isFallback(r) ? (
                          // 판교 화면 · 판교 레시피 없음 — 양재천 값의 판교 환산 + 지점 수동 보정
                          <PangyoMeshRow recipe={r} autoText={pangyoMeshText(r.grindMesh)} onSaved={refresh} />
                        ) : (
                          <SpecRow label={`분쇄도 · ${store === 'pangyo' ? '판교' : '양재천'} EK43`} value={meshFmt(r.grindMesh)} />
                        )
                      ) : (
                        <SpecRow label="분쇄도" value={r.grind || null} />
                      )}
                      <SpecRow label="추출 시간(최대)" value={r.totalTime || null} />
                      <SpecRow
                        label="재료비"
                        value={
                          matCost != null
                            ? `${won(matCost)}${
                                sellPrice != null && sellPrice > 0
                                  ? ` / ${Math.round((matCost / sellPrice) * 100)}%`
                                  : ''
                              }`
                            : null
                        }
                      />
                    </div>

                    {r.pours && r.pours.length > 0 && (
                      <div className="fc-shade-t text-caption" style={{ padding: '10px 0 0', display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {r.pours.map((s, i) => {
                          const cum = r.pours!.slice(0, i + 1).reduce((a, x) => a + x.water, 0);
                          return (
                            <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                              <span className="text-muted-foreground">
                                {s.at ? `${s.at} ` : ''}
                                {pourName(s, i)}
                              </span>
                              <span className="tabular text-foreground">
                                {s.water}g <span className="text-muted-foreground">/ {cum}g</span>
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {r.notes && (
                      <p className="text-caption text-muted-foreground" style={{ whiteSpace: 'pre-wrap', margin: 0 }}>
                        {r.notes}
                      </p>
                    )}

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <span className="tabular text-caption text-muted-foreground">
                        {fmtDate(r.updatedAt)}
                        {recipeEditor(r) && ` · ${recipeEditor(r)}`}
                      </span>
                      {(r.history?.length ?? 0) > 0 && (
                        <button
                          onClick={() => toggleHistory(`${g.beanKey}:${bt}`)}
                          className="tabular text-caption text-muted-foreground hover:text-foreground"
                          style={{ ...ghostBtn, flexShrink: 0 }}
                        >
                          이력 {r.history!.length} {openHistory.has(`${g.beanKey}:${bt}`) ? '▴' : '▾'}
                        </button>
                      )}
                    </div>

                    {/* 이전 버전 목록 — 복원은 편집 폼에 불러온 뒤 저장해야 반영 */}
                    {openHistory.has(`${g.beanKey}:${bt}`) && (r.history?.length ?? 0) > 0 && (
                      <div className="fc-shade-t text-caption" style={{ padding: '10px 0 0', display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {/* 각 줄 = 그 버전으로 저장된 시점 + 바로 다음 버전에서 바뀐 점(최신 줄은 현재 레시피와 비교) */}
                        {r.history!.map((s, i) => {
                          const next = i === 0 ? r : r.history![i - 1];
                          const changes = recipeChanges(s, next);
                          return (
                          <div key={i} style={{ display: 'flex', alignItems: 'baseline', gap: 8, minWidth: 0 }}>
                            <span className="tabular text-muted-foreground" style={{ flexShrink: 0 }}>{fmtDate(s.updatedAt)}</span>
                            <span className="tabular text-foreground" style={{ minWidth: 0 }}>
                              {[
                                s.doseG != null ? `${s.doseG}g` : null,
                                s.waterG != null ? `${s.waterG}g` : null,
                                s.tempC != null ? `${s.tempC}°C` : null,
                                s.grindMesh != null ? `mesh ${meshFmt(s.grindMesh)}` : null,
                                s.totalTime || null,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                              {changes.length > 0 && (
                                <span className="text-muted-foreground" style={{ display: 'block' }}>
                                  → {fmtDate(next.updatedAt)}{recipeEditor(next) ? ` ${recipeEditor(next)}` : ''} 수정: {changes.join(' · ')}
                                </span>
                              )}
                            </span>
                            <span style={{ flex: 1 }} />
                            <button
                              onClick={() => restoreSnapshot(g.beanKey, g.bean, bt, s)}
                              className="text-caption text-muted-foreground hover:text-foreground"
                              style={{ ...ghostBtn, flexShrink: 0 }}
                              title="이 버전을 편집 폼에 불러오기 (저장해야 복원됨)"
                            >
                              복원
                            </button>
                          </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // 레시피 미설정 원두 카드 — 대시보드(unset)와 필터커피 탭 양쪽에서 노출.
  // 발주 직후 레시피 페이지에서도 바로 설정을 유도하기 위함.
  const unsetCard = unsetBeans.length > 0 && (
    <div className="ta-panel min-w-0">
      <p className="mb-3 text-body font-medium">레시피 미설정 원두 <span className="font-normal text-muted-foreground">새 발주</span></p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {unsetBeans.map((rec) => (
          <div key={rec.id} style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <span className="text-body text-foreground" style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {rec.bean}
            </span>
            <span className="tabular text-caption text-muted-foreground" style={{ flexShrink: 0 }}>
              {fmtDate(rec.createdAt)} 발주
              {rec.chosenPrice != null && ` · ${won(rec.chosenPrice)}`}
            </span>
            <span style={{ flex: 1 }} />
            <button
              onClick={() => startUnsetSetup(beanKeyOf(rec), rec.bean)}
              className="ta-btn"
              style={{ height: 30, paddingLeft: 12, paddingRight: 12, fontSize: 12, flexShrink: 0 }}
            >
              레시피 설정 (HOT→ICE)
            </button>
            <button
              onClick={() => deleteUnsetBean(rec)}
              disabled={deletingBean === beanKeyOf(rec)}
              title="발주 기록 삭제"
              className="text-muted-foreground hover:text-foreground"
              style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 12, flexShrink: 0, padding: 6, margin: -6 }}
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </div>
  );

  // 판매가 미책정 카드 — 발주는 됐는데 판매가가 아직 없는 기록. 책정은 원두 장부 줄 펼침의 '판매가'에서
  // (saleprice 권한) 하므로 여기서는 건수·원두명만 보여주고 링크로 유도한다.
  const unpriced = purchases.filter(needsPrice); // X로 숨긴 건 · 선물 원두 제외
  const unpricedCard = unpriced.length > 0 && (
    <div className="ta-panel min-w-0">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <p className="text-body font-medium" style={{ margin: 0 }}>판매가 미책정 <span className="font-normal text-muted-foreground tabular">{unpriced.length}건</span></p>
        <span
          className="text-caption text-muted-foreground"
          style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
        >
          {unpriced.slice(0, 3).map((r) => r.bean).join(' · ')}
          {unpriced.length > 3 && ' 외'}
        </span>
        <span style={{ flex: 1 }} />
        <Link
          href="/garden/filtercoffee"
          className="ta-btn"
          style={{ height: 30, paddingLeft: 12, paddingRight: 12, fontSize: 12, flexShrink: 0, textDecoration: 'none' }}
        >
          장부에서 책정 ›
        </Link>
      </div>
    </div>
  );

  return (
    // unset(대시보드) 모드는 아래 캘리브레이션과 같은 풀폭, recipes 모드는 기존 720 유지
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 40, minWidth: 0 }}>
      {/* 레시피 편집 폼 — 설정/수정 클릭 시 상단에 노출 */}
      {draft && (
        <div className="min-w-0">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <p className="ta-label" style={{ marginBottom: 0 }}>
              {draft.bean} — {STORES.find((x) => x.id === draft.store)?.short} {btLabel(draft.brewType)} 레시피
            </p>
            <button
              onClick={resetToHouse}
              className="text-caption text-muted-foreground hover:text-foreground"
              style={{ ...ghostBtn, flexShrink: 0 }}
              title={`${btLabel(draft.brewType)} 기본값(최근 레시피 20개에서 가장 많이 쓴 값)으로 되돌리기`}
            >
              기본값으로 초기화
            </button>
          </div>

          {/* ICE / HOT 전환 — 같은 원두의 다른 타입 레시피로 이동 */}
          <div className="inline-flex gap-1 ta-seg" style={{ margin: '24px 0' }}>
            {BREW_TYPES.map((bt) => {
              const on = draft.brewType === bt;
              return (
                <button
                  key={bt}
                  onClick={() => !on && openEditor(draft.beanKey, draft.bean, bt)}
                  className={`ta-seg-item px-3 py-1 text-body transition-colors ${
                    on ? 'ta-seg-on' : ''
                  }`}
                  style={on ? brewOnStyle(bt) : undefined}
                >
                  {btLabel(bt)}
                </button>
              );
            })}
          </div>

          {/* 기본 스펙 — 태블릿 '바로 수정' 탭과 같은 − / + 조절 (분쇄도는 « » 0.5) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 460 }}>
            <StepField {...stepProps('doseG', Number(draft.doseG) || null, (n) => setD('doseG', String(n)))} />
            <StepField {...stepProps('tempC', Number(draft.tempC) || null, (n) => setD('tempC', String(n)))} />
            <StepField
              {...stepProps('timeSec', parseTime(draft.totalTime), (n) => {
                // 추출 시간은 마지막 푸어 시작보다 짧아질 수 없다
                const last = startsOf(draft.pours)?.slice(-1)[0];
                if (last == null || n > last || n > (parseTime(draft.totalTime) ?? 0)) setD('totalTime', fmtTime(n));
              })}
              label="추출 시간(최대)" />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
              <StepField
                label="분쇄도 EK43"
                sub={draft.store === 'pangyo' ? '판교' : '양재천'}
                text={draft.grindMesh || '—'}
                big
                minusOff={meshCur != null && meshCur <= MESH_MIN}
                plusOff={meshCur != null && meshCur >= MESH_MAX}
                onStep={(dir, big) => adjMesh(dir * (big ? 0.5 : 0.1))}
              />
              {draft.store === 'yangjae' && draft.grindMesh && pangyoMeshText(Number(draft.grindMesh)) === '재측정 필요' && (
                <p className="text-body text-muted-foreground" style={{ margin: '4px 0 0' }}>
                  판교점 EK43 메쉬 — 재얼라인 이후 재측정 필요 (6/8/10 프로토콜 측정을 올려주세요)
                </p>
              )}
              {draft.store === 'yangjae' && draft.grindMesh && pangyoMeshText(Number(draft.grindMesh)) != null && pangyoMeshText(Number(draft.grindMesh)) !== '재측정 필요' && (
                <span className="tabular text-caption text-muted-foreground">
                  판교점 EK43 메쉬 ≈ {pangyoMeshText(Number(draft.grindMesh))}
                </span>
              )}
            </div>
          </div>

          {/* 푸어링 단계 — 총 추출량은 − / + 5g, 차수별 물량은 5g 단위 드랍다운 */}
          <div style={{ marginTop: 28, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <span className="text-caption text-muted-foreground">푸어링 (단계별 물 투입량)</span>
            {/* 총 추출량 먼저 → 푸어링 횟수(뜸 뒤 1~5번). 둘 중 무엇을 바꿔도 뜸을 뺀 나머지를 5g 단위로 다시 나눈다 */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <span className="text-body text-foreground" style={{ width: 76, flexShrink: 0 }}>총 추출량</span>
              <Stepper {...stepProps('waterG', draftWater || null, setTotalWater)} label="총 추출량" />
              <div className="inline-flex gap-1 ta-seg">
                {POUR_COUNT_OPTS.map((n) => (
                  <button
                    key={n}
                    onClick={() => setPourCount(n)}
                    className={`ta-seg-item px-3 py-1 text-body transition-colors ${pourCountOf(draft.pours) === n ? 'ta-seg-on' : ''}`}
                    title={`뜸 뒤 ${n}번에 나눠 붓기 — 총 물량은 그대로`}
                  >
                    {n}번 푸어
                  </button>
                ))}
              </div>
              <span className="text-caption text-muted-foreground">뜸 제외 · 총량·횟수를 바꾸거나 차수를 지우면 5g 단위로 다시 나눠요</span>
            </div>
            {draft.pours.map((p, i) => {
              const cum = draft.pours.slice(0, i + 1).reduce((a, s) => a + s.water, 0);
              return (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <span className="text-body text-foreground" style={{ width: 76, flexShrink: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {p.at ? `${p.at} ` : ''}
                    {pourName(p, i)}
                  </span>
                  <select
                    value={String(p.water)}
                    onChange={(e) => setPour(i, Number(e.target.value))}
                    className="ta-input tabular"
                    style={{ width: 96, cursor: 'pointer' }}
                  >
                    {withCur(POUR_OPTS, p.water).map((w) => (
                      <option key={w} value={w}>
                        {w}g
                      </option>
                    ))}
                  </select>
                  <span className="tabular text-caption text-muted-foreground" style={{ flexShrink: 0 }}>
                    누적 {cum}g
                  </span>
                  <span style={{ flex: 1 }} />
                  <button
                    onClick={() => removePour(i)}
                    className="text-muted-foreground hover:text-foreground"
                    style={{ ...ghostBtn, fontSize: 12, flexShrink: 0 }}
                    title={i > 0 ? '차수 삭제 — 총 추출량은 그대로, 남은 차수에 다시 나눠요' : '단계 삭제'}
                  >
                    ×
                  </button>
                </div>
              );
            })}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button onClick={addPour} className="ta-btn" style={{ height: 30, paddingLeft: 12, paddingRight: 12, fontSize: 12 }}>
                + 푸어링 추가
              </button>
              {draftWater > 0 && (
                <span className="tabular text-caption text-muted-foreground">
                  총 물량 {draftWater}g{ratioOf(Number(draft.doseG) || null, draftWater) ? ` · 비율 ${ratioOf(Number(draft.doseG) || null, draftWater)}` : ''}
                </span>
              )}
            </div>
          </div>

          {/* 푸어 시작 시각 — 뜸으로 시작하는 레시피만. 정해 두면 추출 화면이 시간축으로 보인다 (2026-12-17) */}
          {!!pourCountOf(draft.pours) && (
            <div style={{ marginTop: 20, maxWidth: 460 }}>
              <PourTimeEditor
                starts={startsOf(draft.pours)}
                count={pourCountOf(draft.pours)!}
                total={parseTime(draft.totalTime)}
                waters={draft.pours.map((p) => p.water)}
                onChange={(starts) => setDraft((d) => (d ? { ...d, pours: withStarts(d.pours, starts) } : d))}
              />
            </div>
          )}

          {/* 가수 — 추출 뒤 서버에 더하는 물(5g 단위). 추출량·비율에는 넣지 않고 음료량으로만 더한다 (2026-11-13) */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginTop: 12 }}>
            <span className="text-body text-foreground" style={{ width: 76, flexShrink: 0 }}>가수</span>
            <Stepper {...stepProps('bypassG', draft.bypassG, (n) => setDraft((d) => (d ? { ...d, bypassG: n } : d)))} />
            <span className="tabular text-caption text-muted-foreground">
              추출 후 서버에 더하는 물 · 추출량·비율에는 포함 안 함
              {draft.bypassG > 0 && draftWater > 0 && ` · 음료량 ${draftWater + draft.bypassG}g`}
            </span>
          </div>

          {/* 테이스팅 노트 — 발주 때 입력한 노트가 그대로 채워져 있고, 칩으로 더하거나 지운다 */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 24 }}>
            <span className="text-caption text-muted-foreground">테이스팅 노트 (ICE/HOT 공통 · 발주 때 노트에서 시작)</span>
            <TastingNoteEditor value={draft.tasting} onChange={(v) => setD('tasting', v)} />
          </div>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 24 }}>
            <span className="text-caption text-muted-foreground">메모</span>
            <textarea
              value={draft.notes}
              onChange={(e) => setD('notes', e.target.value)}
              placeholder={draft.notesHint || '메모를 남기면 카드에 표시돼요'}
              className="ta-input w-full"
              style={{ height: 'auto', minHeight: 96, paddingTop: 8, paddingBottom: 8, resize: 'vertical' }}
            />
          </label>

          <div style={{ display: 'flex', gap: 8, marginTop: 28 }}>
            <button onClick={saveDraft} disabled={saving} className="ta-btn-primary" style={{ flex: 1 }}>
              {saving ? '저장 중…' : `${btLabel(draft.brewType)} 레시피 저장`}
            </button>
            <button
              onClick={() => {
                setDraft(null);
                setChainIceFor(null);
              }}
              className="ta-btn"
            >
              취소
            </button>
          </div>
        </div>
      )}

      {/* 필터커피 — 모든 레시피 원두를 국가별 그룹으로, 카드 전체 기능(수정·이력·재고칩) */}
      {section === 'recipes' && (
        <div className="min-w-0" style={{ display: 'flex', flexDirection: 'column', gap: 36, paddingBottom: 72 }}>
          {loading && <p className="text-body text-muted-foreground">불러오는 중…</p>}
          {/* 지점 — 레시피는 지점별(2026-10-30). 기기에 기억돼 레시피 보드와 공유 */}
          {/* 맨 윗줄(2026-11-25 시안 B) — 왼쪽 지점 탭(선택) · 오른쪽 도구 링크(이동: 추출 평가 모아보기 · 분쇄도 측정 · 원두카드) */}
          <div className="fc-bar text-body">
            <div className="fc-bar-main">
              <div role="tablist" aria-label="레시피 지점" style={{ display: 'flex', gap: 26 }}>
                {[...STORES].reverse().map((s) => (
                  <button key={s.id} type="button" role="tab" aria-selected={store === s.id} onClick={() => pickStore(s.id)} className={`fc-tab ${store === s.id ? 'on' : ''}`}>
                    {s.label}
                  </button>
                ))}
              </div>
              {store === 'pangyo' && <span className="text-caption text-muted-foreground">없는 원두는 양재천 레시피를 보여줘요</span>}
            </div>
            <div style={{ display: 'flex', gap: '0 24px', flexWrap: 'wrap' }}>
              <Link href="/garden/filtercoffee/feedback" className="fc-go" title="필터커피 라인업에서 남긴 추출 평가 모아보기">
                추출 평가
              </Link>
              <BrewerEditLink />
              <Link href="/garden/filtercoffee/backups" className="fc-go" title="주간 백업에서 지운 원두 기록 되살리기">
                백업 · 복구
              </Link>
              {toolTabs.includes('calibration') && (
                <Link href="/garden/calibration" className="fc-go">
                  분쇄도 측정
                </Link>
              )}
              {toolTabs.includes('beancard') && (
                <Link href="/garden/beancard" className="fc-go">
                  원두카드 인쇄
                </Link>
              )}
            </div>
          </div>

          {/* 화면 하단 가운데 고정 버튼 묶음(2026-11-25) — 레시피 보드(레시피가 있는 원두가 있을 때만) · 원두 발주(발주 권한) */}
          <div className="fc-dock print:hidden">
            {!loading && activeGroups.length > 0 && <RecipeBoardFab />}
            {toolbar}
          </div>
          {!loading && activeGroups.length === 0 && unsetBeans.length === 0 && (
            <p className="text-body text-muted-foreground">
              아직 원두가 없어요. [원두 발주]로 원두를 저장하면 여기에서 레시피를 만들 수 있어요.
            </p>
          )}

          {!loading && ledgerRows.length > 0 && (
            <RecipeLedger
              rows={ledgerRows.filter((r) => (ledgerTab === TAB_ALL ? true : ledgerTab === TAB_ETC ? !ledgerListed.has(r.country) : r.country === ledgerTab))}
              // 국가 탭 — 묶음은 단계(설정 필요 → 판매 대기 → 판매 중)로 하고, 국가는 탭으로 거른다(2026-11-29 시안 B)
              filters={<ArchiveCountryTabs tabs={ledgerTabs} value={ledgerTab} onChange={setSelectedCountry} rowRef={ledgerTabsRef} />}
              onSetup={(r, bt) => openEditor(r.beanKey, r.bean, bt)}
              onSetupBoth={(r) => startUnsetSetup(r.beanKey, r.bean)}
              onDeleteUnset={(r) => {
                const rec = unsetBeans.find((x) => beanKeyOf(x) === r.beanKey);
                if (rec) deleteUnsetBean(rec);
              }}
              deleting={deletingBean}
              canEditPrice={canEditPrice}
              onPriceSaved={(rec) => setPurchases((prev) => prev.map((r) => (r.id === rec.id ? rec : r)))}
              renderOrders={orders.history}
              renderPricing={pricing.block}
              renderDetail={(k) => {
                const g = activeGroups.find((x) => x.beanKey === k);
                return g ? renderBeanCard(g, true) : null;
              }}
            />
          )}

          {/* 필터 커피 아카이브(구 보관함) — 보관·소진 처리한 원두 카드. 펼쳐서 보고 '보관 해제'로 되돌린다 */}
          {!loading && archivedGroups.length > 0 && (
            <div className="min-w-0">
              <button
                onClick={() => setArchiveOpen((o) => !o)}
                className="text-body text-muted-foreground hover:text-foreground"
                style={{ ...ghostBtn, marginBottom: archiveOpen ? 24 : 0 }}
              >
                필터 커피 아카이브 {archivedGroups.length} {archiveOpen ? '▴' : '▾'}
              </button>
              {/* 국가별 묶음 — 국가 가나다순·기타 맨 뒤 (위 국가 섹션과 같은 규칙) */}
              {archiveOpen && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>
                  {Array.from(
                    archivedGroups.reduce((m, g) => m.set(countryOf(g.bean), [...(m.get(countryOf(g.bean)) ?? []), g]), new Map<string, BeanGroup[]>())
                  )
                    .sort(([a], [b]) => (a === ETC ? 1 : b === ETC ? -1 : a.localeCompare(b, 'ko')))
                    .map(([country, groups]) => (
                      <div key={country} className="min-w-0">
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 16 }}>
                          <h4 className="text-body font-medium text-foreground" style={{ margin: 0 }}>{country}</h4>
                          <span className="text-caption text-muted-foreground">{groups.length}종</span>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '24px 12px' }}>
                          {groups.map((g) => (
                            <div key={g.beanKey} className="min-w-0" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                              {renderBeanCard(g)}
                              {/* 보관한 원두의 판매가·발주 기록 — 읽기 전용(원두카드 링크만) */}
                              <div className="text-caption" style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '0 4px' }}>
                                {pricing.block(g.beanKey, { readOnly: true })}
                                {orders.history(g.beanKey, { readOnly: true })}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}

          {!loading && activeGroups.length > 0 && (
            <p className="text-body text-muted-foreground" style={{ margin: 0 }}>
              판교 분쇄도는 지점 캘리브레이션 실측 기반 메쉬 값입니다. <strong>*</strong>는 잠정 범위(메쉬 실측 전),
              &lsquo;재측정 필요&rsquo;는 재얼라인 이후 새 측정이 아직 없다는 뜻입니다 —{' '}
              <Link href="/garden/calibration/report" className="underline hover:text-foreground">
                리포트 보기
              </Link>
            </p>
          )}
        </div>
      )}

      {/* 레시피 미설정 원두 — 가격 세팅에서 저장한 원두 목록 (대시보드) */}
      {section === 'unset' && unsetBeans.length === 0 && !loading && (
        <p className="text-body text-muted-foreground" style={{ margin: 0 }}>
          레시피 미설정 원두가 없어요. 레시피 카드는{' '}
          <Link href="/garden/filtercoffee" className="underline hover:text-foreground">필터커피</Link>
          에서 관리합니다.
        </p>
      )}
      {/* 판매가 미책정 — 책정 담당자가 대시보드만 봐도 대기 건을 알 수 있게 */}
      {section === 'unset' && unpricedCard}
      {section === 'unset' && unsetCard}

      {/* 발주 기록의 수령 창 · 발주 메시지 미리보기 */}
      {orders.overlays}
    </div>
  );
}

// ICE/HOT 배지 — ICE 하늘색 / HOT 갈색 칩(lib/garden/brew-colors, 2026-11-01)
function BrewBadge({ bt }: { bt: BrewType }) {
  return (
    <span
      className="rounded-sm text-caption font-medium"
      style={{ padding: '1px 6px', letterSpacing: '0.05em', flexShrink: 0, ...brewOnStyle(bt) }}
    >
      {bt.toUpperCase()}
    </span>
  );
}

// 판교 EK43 분쇄도 행 — 산식 자동값 표시 + 지점 수동 보정(물 pH·미네랄 차이 대응) + 보정 이력.
// 수동값이 있으면 '(보정)' 표기, 자동값은 잠정이면 * 유지. 양재천 값 변경 시 서버가 자동값으로 복귀시킨다.
function PangyoMeshRow({
  recipe,
  autoText,
  onSaved,
}: {
  recipe: DripRecipe;
  autoText: string | null;
  onSaved: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  const manual = recipe.pangyoMesh != null;
  const history = recipe.pangyoMeshHistory ?? [];

  const save = async (mesh: number | null) => {
    if (saving) return;
    setSaving(true);
    const res = await fetch('/api/garden-recipes/pangyo-mesh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ beanKey: recipe.beanKey, brewType: recipe.brewType ?? 'ice', mesh }),
    });
    setSaving(false);
    if (res.ok) {
      setEditing(false);
      onSaved();
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: 12 }}>
        <span className="text-muted-foreground">분쇄도 · 판교 EK43</span>
        {editing ? (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <input
              type="text"
              inputMode="decimal"
              value={value}
              onChange={(e) => setValue(e.target.value.replace(/[^\d.]/g, ''))}
              placeholder={recipe.pangyoMesh != null ? meshFmt(recipe.pangyoMesh) : '8.3'}
              className="ta-input tabular"
              style={{ width: 64, height: 26, fontSize: 12 }}
              autoFocus
            />
            <button onClick={() => save(Number(value))} disabled={saving || value.trim() === ''} className="ta-btn-primary" style={{ height: 26, paddingLeft: 8, paddingRight: 8, fontSize: 12 }}>
              저장
            </button>
            {manual && (
              <button onClick={() => save(null)} disabled={saving} className="ta-btn" style={{ height: 26, paddingLeft: 8, paddingRight: 8, fontSize: 12 }} title="산식 자동값으로 복귀">
                자동으로
              </button>
            )}
            <button onClick={() => setEditing(false)} className="text-muted-foreground hover:text-foreground" style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 12 }}>
              취소
            </button>
          </span>
        ) : (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span className="tabular text-foreground">
              {manual ? `${meshFmt(recipe.pangyoMesh!)} (보정)` : autoText ?? '—'}
            </span>
            <button
              onClick={() => {
                setValue(recipe.pangyoMesh != null ? meshFmt(recipe.pangyoMesh) : '');
                setEditing(true);
              }}
              className="text-muted-foreground hover:text-foreground"
              style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 12, textDecoration: 'underline', padding: 0 }}
              title="판교 물 성질에 맞춰 분쇄도 보정"
            >
              수정
            </button>
            {history.length > 0 && (
              <button
                onClick={() => setHistoryOpen((o) => !o)}
                className="text-muted-foreground hover:text-foreground"
                style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 12, padding: 0 }}
                title="보정 이력"
              >
                이력 {history.length}{historyOpen ? '▴' : '▾'}
              </button>
            )}
          </span>
        )}
      </div>
      {historyOpen && history.length > 0 && (
        <div className="rounded-md bg-muted/40" style={{ padding: '6px 10px', display: 'flex', flexDirection: 'column', gap: 3 }}>
          {history.map((h, i) => (
            <div key={i} className="tabular text-caption text-muted-foreground" style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {h.mesh != null ? `판교 ${h.mesh.toFixed(1)}` : '산식 자동값 복귀'}
                {h.baseMesh != null && h.mesh != null ? ` (양재천 ${h.baseMesh.toFixed(1)} 기준)` : ''}
                {h.reason ? ` — ${h.reason}` : ''}
              </span>
              <span style={{ flexShrink: 0 }}>
                {h.updatedAt.slice(2, 10).replace(/-/g, '.')}
                {h.updatedBy ? ` · ${h.updatedBy.split('@')[0]}` : ''}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SpecRow({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
      <span className="text-muted-foreground">{label}</span>
      <span className="tabular text-foreground">{value}</span>
    </div>
  );
}
