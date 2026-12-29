'use client';

import { useEffect, useMemo, useState } from 'react';
import type { DripRecipe, GardenOptions, PricingSettings, PurchaseRecord, StoreId } from '@/lib/types';
import { currentCost, currentDoseG, currentRange, dosesForBean } from '@/lib/garden/brew-cost';
import Dock from '@/components/ui/Dock';
import { DEFAULT_SETTINGS, computePricing, normalize } from '@/lib/pricing';
import { fmtDate } from '@/lib/garden/format';
import { useKakaoOrder } from './KakaoOrder';
import { bandRange, defaultActiveCells, guideRowForCost, ratioRangeLabel, type ActiveCells } from '@/lib/garden/price-bands';
import PriceBandGuide from './PriceBandGuide';
import GiftMemoFields from './GiftMemoFields';
import BeanReceiveDialog from './BeanReceiveDialog';
import BeanCardRequestDialog from './BeanCardRequestDialog';
import { confirmedEnFor, receiveTodo } from '@/lib/garden/receive';
import { toast } from '@/components/Toast';
import { useHomeStore } from '@/lib/garden/home-store-client';
import Chevron from '@/components/garden/checklist/Chevron';

// 인라인 스타일에서 참조할 midday 토큰 (HSL 변수)
const C = {
  border: 'hsl(var(--border))',
  card: 'hsl(var(--card))',
  muted: 'hsl(var(--muted))',
  accent: 'hsl(var(--accent))',
  fg: 'hsl(var(--foreground))',
  mutedFg: 'hsl(var(--muted-foreground))',
  primary: 'hsl(var(--primary))',
};

const won = (n: number) => `${Math.round(n).toLocaleString('ko-KR')}원`;

// 발주 전용 화면 — 판매가 책정(판매가 선택·공유)은 권한이 분리된 '판매가 설정' 탭
// (GardenSalePrice)이 담당한다. 여기서는 발주 기록 저장과 원가 확인까지만 한다.
// receiveId — 작업 보드의 수령 카드에서 넘어오면(?receive=<id>) 그 발주의 수령 창을 바로 연다
// embedded — 원두 장부(BeanLedger)의 [원두 발주] 패널로 쓸 때(2026-11-24). 입력 폼만 보여주고 '이전 발주 리스트'는
//   장부 줄 펼침의 '발주 기록'(LedgerOrders)이 대신한다. 저장하면 onSaved 로 알려 장부가 다시 불러온다.
export default function GardenService({
  receiveId = null,
  embedded = false,
  onSaved,
}: {
  receiveId?: string | null;
  embedded?: boolean;
  onSaved?: (bean: string) => void;
}) {
  const [settings, setSettings] = useState<PricingSettings>(DEFAULT_SETTINGS);
  const [bean, setBean] = useState('');
  // 영문 원두명 — 발주 때는 선택 입력(임시). 수령 후 봉투 표기를 보고 확정한다 (2026-11-19)
  const [beanEn, setBeanEn] = useState('');
  const [tastingNotes, setTastingNotes] = useState(''); // 테이스팅 노트 — 원두카드 인쇄용
  // 라인업 코멘트(레시피 보드 원두명 옆, 예: 선물) · 선물 원두(판매가·원두카드 흐름 제외) — lib/garden/gift.ts (2026-12-10)
  const [boardMemo, setBoardMemo] = useState('');
  const [gift, setGift] = useState(false);
  const [roastery, setRoastery] = useState('');
  // 발주 날짜 — 기본 오늘(KST). 로스팅 날짜는 발주 시점엔 모르므로 수령 후 [수령] 버튼으로 기재
  const [orderDate, setOrderDate] = useState(() => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10));
  const [receivingId, setReceivingId] = useState<string | null>(receiveId); // [수령] 클릭한 기록 — 수령 창(로스팅 날짜·영문명 확정)
  const [cardReqId, setCardReqId] = useState<string | null>(null); // [카드] 클릭한 기록 — 원두카드 요청 창 (2026-12-11)
  const [staffName, setStaffName] = useState('');
  // 받을 지점 — 발주 카톡 문구에 들어간다(로스터리가 매번 배송지를 물어서, 2026-11-03).
  // 기본값은 이 기기의 지점 선택(레시피 탭·보드와 같은 localStorage 키)
  const [store, setStore] = useState<StoreId>('yangjae');
  useEffect(() => {
    if (localStorage.getItem('garden-board-store') === 'pangyo') setStore('pangyo');
  }, []);
  // 공용 기기는 그 기기의 지점, 직원은 오늘 근무 지점으로 — 기기에 남은 선택보다 앞선다(lib/garden/home-store-client)
  useHomeStore(setStore);
  // 발주한 스탭이름 — 기록에 'OOO님'으로 표시
  // 드롭다운 명단(스탭이름·로스팅사) — 설정에서 관리, 새 이름 저장 시 자동 추가
  const [options, setOptions] = useState<GardenOptions>({ staffNames: [], roasteries: [] });
  const [price, setPrice] = useState<number>(0);
  // 원두봉투 스캔 상태 — 인식 결과로 원두명·로스팅사·용량 자동 기입
  const [scanning, setScanning] = useState(false);
  const [scanMsg, setScanMsg] = useState<string | null>(null);
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [purchasesLoaded, setPurchasesLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  // 카톡 발주 [발주] 버튼·미리보기 — components/garden/KakaoOrder (판매가 설정 화면과 공유)
  const kakao = useKakaoOrder(!embedded);
  // 창(embedded) 모드 — 산식 기준·참고표는 접어 두고 한 줄 요약만 보여준다
  const [basisOpen, setBasisOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  const refreshPurchases = async () => {
    const res = await fetch('/api/purchases', { cache: 'no-store' });
    if (res.ok) setPurchases(await res.json());
    setPurchasesLoaded(true);
  };
  useEffect(() => {
    refreshPurchases();
    fetch('/api/garden-options', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setOptions({ staffNames: j.staffNames ?? [], roasteries: j.roasteries ?? [] }));
  }, []);

  // 레시피 도징 — 재료비는 발주 당시 스냅샷이 아니라 지금 레시피 도징(ICE·HOT 중간값)으로 본다 (2026-11-13 대표 지시).
  // 발주 뒤 레시피가 바뀌면(예: ICE 20g → 22g) 발주 기록의 재료비도 따라간다. 불러오기 실패 시 기준값(20g·18g)으로 계산.
  const [recipes, setRecipes] = useState<DripRecipe[]>([]);
  useEffect(() => {
    fetch('/api/garden-recipes', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : []))
      .then((j) => setRecipes(Array.isArray(j) ? j : []))
      .catch(() => {});
  }, []);
  // 입력 중인 원두에 레시피가 있으면(재발주) 기준 도징을 그 레시피 중간값으로 맞춘다 — 이후 손으로 고칠 수 있다
  const beanKey = normalize(bean);
  useEffect(() => {
    if (!beanKey) return;
    const d = dosesForBean(recipes, beanKey);
    if (!d.ice.fromRecipe && !d.hot.fromRecipe) return;
    setSettings((s) => ({ ...s, doseG: currentDoseG(recipes, beanKey) }));
  }, [beanKey, recipes]);

  // 잔존율·투입량이 0이면(입력창 비움) 재료비 0원·판매가 0원이 그대로 저장되므로 결과 자체를 막는다
  const result = useMemo(
    () =>
      price > 0 && settings.capacityG > 0 && settings.yieldRate > 0 && settings.yieldRate <= 1 && settings.doseG > 0
        ? computePricing(price, settings)
        : null,
    [price, settings]
  );

  // 권장 배수 = 판매가 설정 참고표에서 재료비가 속한 행의 초록 칸 범위 (2026-11-03, 이전엔 4.0~5.5 고정).
  // 손으로 고치는 칸은 없앴다 — 저장 버튼 아래 참고표(보기 전용)가 칸 상태를 불러와 onChange 로 넘겨준다.
  const [bandCells, setBandCells] = useState<ActiveCells>(defaultActiveCells);
  const bandRow = result ? guideRowForCost(result.costPerCup) : null;
  useEffect(() => {
    if (bandRow == null) return;
    const band = bandRange(bandCells[String(bandRow)] ?? []);
    if (band) setSettings((s) => ({ ...s, minMult: band.lo, maxMult: band.hi }));
  }, [bandRow, bandCells]);

  const setNum = (key: keyof PricingSettings, v: number) =>
    setSettings((s) => ({ ...s, [key]: v }));

  const savePurchase = async () => {
    if (!result || !bean.trim() || price <= 0 || saving) return;
    setSaving(true);
    const saveRes = await fetch('/api/purchases', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bean: bean.trim(),
        beanEn: beanEn.trim() || undefined,
        tastingNotes: tastingNotes.trim() || undefined,
        boardMemo: boardMemo.trim() || undefined,
        gift: gift || undefined,
        roastery: roastery.trim() || undefined,
        orderDate: orderDate || undefined,
        store,
        staffName: staffName.trim() || undefined,
        purchasePrice: price,
        settings,
        costPerCup: result.costPerCup,
        rangeLow: result.rangeLow,
        rangeHigh: result.rangeHigh,
      }),
    });
    // 직접 입력한 새 로스팅사는 드롭다운 명단에 자동 추가 (스탭이름은 직원 명부에서 온다)
    const r = roastery.trim();
    const newRoastery = r && !options.roasteries.includes(r);
    if (newRoastery) {
      const next: GardenOptions = {
        staffNames: options.staffNames,
        roasteries: [r, ...options.roasteries],
      };
      setOptions(next);
      await fetch('/api/garden-options', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      });
    }
    await refreshPurchases();
    setSaving(false);
    // 패널 모드 — 실패하면 닫지 않고 알린다(입력 내용 보존), 성공하면 장부에 알려 목록을 다시 불러오게 한다
    if (embedded) {
      if (!saveRes.ok) {
        const j = await saveRes.json().catch(() => null);
        toast(j?.error ?? '발주를 저장하지 못했어요.', 'error');
        return;
      }
      onSaved?.(bean.trim());
    }
  };

  const deletePurchase = async (id: string) => {
    await fetch('/api/purchases', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    refreshPurchases();
  };

  // [수령]을 누를 수 있는지 — 설정 › '원두 수령 담당'이 지정돼 있으면 그 사람들만 (서버가 판정)
  const [canReceive, setCanReceive] = useState(true);
  useEffect(() => {
    fetch('/api/purchases/receive', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setCanReceive(j.allowed !== false))
      .catch(() => {});
  }, []);
  const receiving = useMemo(() => purchases.find((r) => r.id === receivingId) ?? null, [purchases, receivingId]);
  const cardReq = useMemo(() => purchases.find((r) => r.id === cardReqId) ?? null, [purchases, cardReqId]);
  // 같은 원두에 이미 확정된 영문명 — 재발주면 비워 둬도 서버가 이어받는다
  const inheritedEn = useMemo(() => (bean.trim() ? confirmedEnFor(purchases, bean) : null), [purchases, bean]);

  // 발주 기록 — 원두별 그룹(각 그룹 최신순), 그룹은 최근 기록순
  const purchaseGroups = useMemo(() => {
    const m = new Map<string, PurchaseRecord[]>();
    for (const r of purchases) {
      const k = normalize(r.bean);
      const arr = m.get(k) ?? [];
      arr.push(r);
      m.set(k, arr);
    }
    const groups = Array.from(m.values()).map((rs) =>
      rs.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    );
    groups.sort((a, b) => b[0].createdAt.localeCompare(a[0].createdAt));
    return groups;
  }, [purchases]);

  // 창 모드 — 짝이 되는 항목(로스팅사·스탭 / 발주 날짜·받을 지점)은 두 칸으로. 예전 화면은 한 줄에 하나 그대로
  const pair: React.CSSProperties = embedded
    ? { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px 24px', alignItems: 'center', minWidth: 0 }
    : { display: 'contents' };

  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      {!embedded && receiving && canReceive && (
        <BeanReceiveDialog
          record={receiving}
          onClose={() => setReceivingId(null)}
          onSaved={(updated) => setPurchases((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))}
        />
      )}
      {!embedded && cardReq && canReceive && !receiving && (
        <BeanCardRequestDialog
          record={cardReq}
          onClose={() => setCardReqId(null)}
          onSaved={(updated) => setPurchases((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))}
          onNeedReceive={() => {
            setReceivingId(cardReq.id);
            setCardReqId(null);
          }}
        />
      )}
      <div className={embedded ? 'fc-form' : 'divide-y divide-border'}>
        <div className="min-w-0 pb-[54px]" style={{ display: embedded ? 'none' : undefined }}>
          <p className="ta-label">판매가 산식 기준</p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px 12px' }}>
            <Field label="구매 용량(g)" value={settings.capacityG} onChange={(v) => setNum('capacityG', v)} />
            {/* 세팅 로스 — 발주 후 세팅(다이얼 맞추기)에 쓰는 양(기본 10%). 저장값은 기존대로 남는 비율(yieldRate = 1 − 로스) */}
            <Field label="세팅 로스(%)" value={Math.round((1 - settings.yieldRate) * 100)} onChange={(v) => setNum('yieldRate', 1 - v / 100)} />
            {/* 기준 도징 — ICE·HOT 도징량 중간값(기준값 20g·18g → 19g). 판매가 판단 기준 (2026-11-03) */}
            <Field label="기준 도징(g, ICE·HOT 평균)" value={settings.doseG} onChange={(v) => setNum('doseG', v)} />
          </div>
        </div>

        <div className={embedded ? 'min-w-0' : 'min-w-0 py-[54px]'}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
            <p className="ta-label">{embedded ? '원두' : '원두 정보 입력'}</p>
            {/* 원두봉투 촬영 → AI 인식으로 원두명·로스팅사·용량 자동 기입 (영수증 인식과 동일 패턴) */}
            <label className={embedded ? 'fc-txt text-body' : 'ta-btn'} style={embedded ? { cursor: 'pointer' } : { height: 30, paddingLeft: 10, paddingRight: 10, fontSize: 12, cursor: 'pointer' }}>
              {scanning ? '인식 중…' : embedded ? '원두봉투 스캔' : '📷 원두봉투 스캔'}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                style={{ display: 'none' }}
                disabled={scanning}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  setScanning(true);
                  setScanMsg(null);
                  try {
                    const fd = new FormData();
                    fd.append('file', file);
                    const res = await fetch('/api/garden-bean-scan', { method: 'POST', body: fd });
                    const j = await res.json();
                    if (!res.ok) throw new Error(j.error ?? '인식에 실패했어요.');
                    const x = j.extraction as {
                      beanName: string | null;
                      beanNameEn?: string | null;
                      roastery: string | null;
                      weightG: number | null;
                      roastLevel: string | null;
                      tastingNotes: string | null;
                    };
                    // 영문 위주 이름이면 영문 원두명으로, 아니면 한글 원두명으로 기입
                    if (x.beanName) {
                      if (/^[\x00-\x7F]*$/.test(x.beanName)) setBeanEn(x.beanName);
                      else setBean(x.beanName);
                    }
                    // 봉투에 로마자로 인쇄된 표기가 있으면 그 철자 그대로
                    if (x.beanNameEn) setBeanEn(x.beanNameEn);
                    if (x.tastingNotes) setTastingNotes(x.tastingNotes);
                    if (x.roastery) setRoastery(x.roastery);
                    if (x.weightG) setSettings((s) => ({ ...s, capacityG: x.weightG! }));
                    const got = [
                      x.beanName && `원두명`,
                      x.roastery && `로스팅사`,
                      x.weightG && `용량 ${x.weightG}g`,
                      x.roastLevel && `배전도 ${x.roastLevel}`,
                      x.tastingNotes && `노트: ${x.tastingNotes}`,
                    ].filter(Boolean);
                    setScanMsg(
                      got.length
                        ? `✓ 인식 완료 — ${got.join(' · ')}. 공급가만 입력하면 돼요.`
                        : '⚠ 봉투에서 정보를 읽지 못했어요. 라벨이 잘 보이게 다시 찍어주세요.'
                    );
                  } catch (err) {
                    setScanMsg(`⚠ ${(err as Error).message}`);
                  } finally {
                    setScanning(false);
                  }
                }}
              />
            </label>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {scanMsg && (
              <p className="text-body text-muted-foreground" style={{ margin: 0 }}>{scanMsg}</p>
            )}
            <input
              value={bean}
              onChange={(e) => setBean(e.target.value)}
              placeholder="원두명 (예: 에티오피아 게뎁)"
              className="ta-input w-full"
            />
            {/* 영문명은 선택 — 한글만 보고 적으면 철자가 틀리기 쉬워, 수령 때 봉투 표기로 확정한다 */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
              <input
                value={beanEn}
                onChange={(e) => setBeanEn(e.target.value)}
                placeholder="영문 원두명 (선택 — 몰라도 돼요)"
                autoCorrect="off"
                spellCheck={false}
                className="ta-input w-full"
              />
              <span className="text-caption text-muted-foreground">
                {inheritedEn && (!beanEn.trim() || beanEn.trim() === inheritedEn)
                  ? `확정된 영문명 ${inheritedEn} — 그대로 이어받아요`
                  : '비워 둬도 저장돼요. 원두를 받으면 봉투를 보고 확정해요'}
              </span>
            </div>
            <input
              value={tastingNotes}
              onChange={(e) => setTastingNotes(e.target.value)}
              placeholder="테이스팅 노트 (예: 말린 무화과, 오렌지, 아카시아, 꿀) — 원두카드용"
              className="ta-input w-full"
            />
            <GiftMemoFields memo={boardMemo} gift={gift} onMemo={setBoardMemo} onGift={setGift} />
            {embedded && <p className="ta-label" style={{ margin: '12px 0 -8px' }}>발주</p>}
            <div style={pair}>
            <PickOrType
              value={roastery}
              onChange={setRoastery}
              list={options.roasteries}
              selectPlaceholder="로스팅사 선택"
              inputPlaceholder="로스팅사 (예: 언스페셜티)"
            />
            <PickOrType
              value={staffName}
              onChange={setStaffName}
              list={options.staffNames}
              selectPlaceholder="스탭이름 선택"
              inputPlaceholder="스탭이름 (예: 홍길동)"
              optionLabel={(n) => `${n}님`}
            />
            </div>
            <div style={pair}>
            {/* 로스팅 날짜는 봉투에 찍혀 와서 발주 시점엔 모른다 — 수령 후 발주 리스트의 [수령]으로 기재 */}
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <span className="text-caption text-muted-foreground" style={{ flexShrink: 0 }}>발주 날짜</span>
              <input
                type="date"
                value={orderDate}
                onChange={(e) => setOrderDate(e.target.value)}
                className="ta-input tabular"
                style={{ flex: 1, minWidth: 0 }}
              />
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <span className="text-caption text-muted-foreground" style={{ flexShrink: 0 }}>받을 지점</span>
              <div className="inline-flex gap-1 ta-seg" style={{ flexShrink: 0 }}>
                {(['yangjae', 'pangyo'] as StoreId[]).map((id) => (
                  <button
                    key={id}
                    onClick={() => setStore(id)}
                    className={`ta-seg-item px-2.5 py-1 text-body transition-colors ${store === id ? 'ta-seg-on' : ''}`}
                  >
                    {id === 'pangyo' ? '판교' : '양재천'}
                  </button>
                ))}
              </div>
            </div>
            </div>
            {embedded && <p className="ta-label" style={{ margin: '12px 0 -8px' }}>가격</p>}
            {/* 구매 용량 — 500g/1000g 프리셋 + 직접 입력 (잔당 재료비 계산 기준) */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <span className="text-caption text-muted-foreground" style={{ flexShrink: 0 }}>구매 용량</span>
              <div className="inline-flex gap-1 ta-seg" style={{ flexShrink: 0 }}>
                {[500, 1000].map((g) => {
                  const on = settings.capacityG === g;
                  return (
                    <button
                      key={g}
                      onClick={() => setNum('capacityG', g)}
                      className={`ta-seg-item px-2.5 py-1 text-body transition-colors ${
                        on ? 'ta-seg-on' : ''
                      }`}
                    >
                      {g}g
                    </button>
                  );
                })}
              </div>
              <input
                type="number"
                value={settings.capacityG || ''}
                onChange={(e) => setNum('capacityG', Number(e.target.value) || 0)}
                placeholder="직접 입력"
                className="ta-input tabular"
                style={{ flex: 1, minWidth: 0 }}
              />
              <span className="text-caption text-muted-foreground" style={{ flexShrink: 0 }}>g</span>
            </div>
            <div style={{ display: 'flex', gap: 8, minWidth: 0 }}>
              <input
                type="text"
                inputMode="numeric"
                value={price ? price.toLocaleString('ko-KR') : ''}
                onChange={(e) => setPrice(Number(e.target.value.replace(/[^\d]/g, '')) || 0)}
                placeholder={`공급가 000,000 (${settings.capacityG}g·부가세 ${settings.vatIncluded ? '포함' : '별도'})`}
                className="ta-input tabular"
                style={{ flex: 1, minWidth: 0 }}
              />
              {/* 로스터리별 공급가 안내 방식(부가세 포함/별도)에 맞춰 선택 */}
              <div className="inline-flex gap-1 ta-seg" style={{ flexShrink: 0, alignSelf: 'center' }}>
                {([false, true] as boolean[]).map((v) => {
                  const on = !!settings.vatIncluded === v;
                  return (
                    <button
                      key={String(v)}
                      onClick={() => setSettings((s) => ({ ...s, vatIncluded: v }))}
                      className={`ta-seg-item px-2.5 py-1 text-body transition-colors ${
                        on ? 'ta-seg-on' : ''
                      }`}
                      title={v ? '입력한 공급가를 부가세 포함가로 계산' : '입력한 공급가에 부가세 10%를 더해 계산'}
                    >
                      {v ? 'VAT 포함' : 'VAT 별도'}
                    </button>
                  );
                })}
              </div>
            </div>
            {/* 창 모드 — 산식 기준은 한 줄 요약, [변경]으로만 펼친다(이번 발주 건에만 적용) */}
            {embedded && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
                <p className="text-caption text-muted-foreground tabular" style={{ margin: 0, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                  <span>
                    산식 기준 — 기준 도징 {settings.doseG}g(ICE·HOT 평균) · 세팅 로스 {Math.round((1 - settings.yieldRate) * 100)}%
                  </span>
                  <button
                    onClick={() => setBasisOpen((o) => !o)}
                    className="text-muted-foreground hover:text-foreground"
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                    aria-expanded={basisOpen}
                  >
                    변경 <Chevron open={basisOpen} className="ml-1 align-middle" />
                  </button>
                </p>
                {basisOpen && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <Field label="기준 도징(g, ICE·HOT 평균)" value={settings.doseG} onChange={(v) => setNum('doseG', v)} />
                    <Field label="세팅 로스(%)" value={Math.round((1 - settings.yieldRate) * 100)} onChange={(v) => setNum('yieldRate', 1 - v / 100)} />
                  </div>
                )}
              </div>
            )}
          </div>

          {result && (
            <div style={{ marginTop: embedded ? 28 : 40, display: 'flex', flexDirection: 'column', gap: 28, minWidth: 0 }}>
              {embedded ? (
                <>
                  {/* 창 모드 — 결과는 요약 면 하나, 저장 버튼은 오른쪽 아래 */}
                  <div className="ta-surface tabular" style={{ display: 'flex', gap: '14px 32px', flexWrap: 'wrap', padding: '16px 18px' }}>
                    <span className="text-caption text-muted-foreground">
                      <span className="text-title text-foreground" style={{ display: 'block' }}>{won(result.costPerCup)}</span>
                      잔당 재료비 (VAT 포함)
                    </span>
                    <span className="text-caption text-muted-foreground">
                      <span className="text-title text-foreground" style={{ display: 'block' }}>
                        {won(result.rangeLow)} ~ {won(result.rangeHigh)}
                      </span>
                      권장 판매 범위 (VAT 포함) · 재료비율 {ratioRangeLabel(settings.minMult, settings.maxMult)}
                      {bandRow != null && ` · 참고표 ${bandRow.toLocaleString('ko-KR')}원 행`}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px 20px', flexWrap: 'wrap' }}>
                    <p className="text-caption text-muted-foreground" style={{ margin: 0, flex: '1 1 240px' }}>
                      저장하면 장부 맨 위에 새 줄로 나타나요. 판매가 책정은 그 줄을 펼쳐서 담당자가 진행해요
                    </p>
                    <button onClick={savePurchase} disabled={saving} className="ta-btn-primary" style={{ marginLeft: 'auto' }}>
                      {saving ? '저장 중…' : '원두 저장하기'}
                    </button>
                  </div>
                </>
              ) : (
                <>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                  <span className="text-caption text-muted-foreground">잔당 재료비 (VAT 포함)</span>
                  <span className="text-display text-foreground tabular">{won(result.costPerCup)}</span>
                </div>
                {/* 권장 재료비율 — 참고표에서 자동 산정(손으로 고치지 않음). 배수 표기는 2026-11-03 폐지 */}
                <span className="text-caption text-muted-foreground tabular">
                  권장 재료비율 <span className="text-body text-foreground">{ratioRangeLabel(settings.minMult, settings.maxMult)}</span>
                  {bandRow != null && ` · 참고표 ${bandRow.toLocaleString('ko-KR')}원 행`}
                </span>
              </div>

              {/* 권장 판매 범위 — 판매가 선택(책정)은 '판매가 설정' 탭 담당이라 여기선 범위만 보여준다 */}
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <span className="text-caption text-muted-foreground">권장 판매 범위</span>
                <span className="text-title text-foreground tabular">
                  {won(result.rangeLow)} ~ {won(result.rangeHigh)}
                </span>
              </div>
              <p className="text-caption text-muted-foreground">
                {embedded
                  ? '저장하면 장부 맨 위에 새 줄로 나타나요. 판매가 책정은 그 줄을 펼쳐서 담당자가 진행해요'
                  : '저장하면 발주 기록으로 남고, 판매가 책정은 필터커피의 원두 줄을 펼쳐서 담당자가 진행해요'}
              </p>

              {/* 2026-12-12 디자인 시스템 v2(D7): 발주 화면의 주 행동 — 하단 고정 알약 */}
              <Dock>
                <button onClick={savePurchase} disabled={saving} className="ta-fab">
                  {saving ? '저장 중…' : `${bean.trim() ? bean.trim() + ' ' : ''}원두 저장하기`}
                </button>
              </Dock>

                </>
              )}

              {/* 참고표 — 지금 원두 재료비 행 강조, 보기 전용(권장 범위 변경은 판매가 설정 화면) */}
              {embedded && (
                <button
                  onClick={() => setGuideOpen((o) => !o)}
                  className="text-caption text-muted-foreground hover:text-foreground"
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, alignSelf: 'flex-start' }}
                >
                  가격대 참고표 <Chevron open={guideOpen} className="ml-1 align-middle" />
                </button>
              )}
              {/* 접혀 있어도 마운트는 유지 — 권장 재료비율을 이 표의 저장값에서 받아 온다 */}
              <div style={{ marginTop: embedded ? 0 : 28, display: embedded && !guideOpen ? 'none' : undefined }}>
                <PriceBandGuide readOnly highlightCost={bandRow} onChange={setBandCells} />
              </div>
            </div>
          )}
        </div>

        {/* 발주 기록 — 같은 원두 재발주 시 원가·판매가 비교 */}
        {!embedded && !purchasesLoaded && (
          <div className="min-w-0 pt-[54px]">
            <p className="ta-label">이전 발주 리스트</p>
            <p className="text-body text-muted-foreground" style={{ margin: 0 }}>불러오는 중…</p>
          </div>
        )}
        {!embedded && purchasesLoaded && purchases.length > 0 && (
          <div className="min-w-0 pt-[54px]">
            <p className="ta-label">이전 발주 리스트</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 36 }}>
              {purchaseGroups.map((group) => (
                <div key={group[0].id}>
                  <p className="text-body text-foreground mb-3">
                    {group[0].bean}
                    {group[0].roastery && (
                      <span className="text-caption text-muted-foreground"> · {group[0].roastery}</span>
                    )}
                  </p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {group.map((rec, i) => {
                      const older = group[i + 1];
                      const cost = currentCost(recipes, rec);
                      const delta = older ? cost - currentCost(recipes, older) : 0;
                      const range = currentRange(recipes, rec);
                      return (
                        <div key={rec.id} className="gs-row">
                          <span className="gs-meta">
                            <span className="tabular text-muted-foreground" style={{ width: 64, flexShrink: 0 }}>{fmtDate(rec.orderDate ?? rec.createdAt)}</span>
                            {rec.store && <span className="text-muted-foreground" style={{ flexShrink: 0 }}>{rec.store === 'pangyo' ? '판교' : '양재천'}</span>}
                            {/* 스탭이름이 있으면 'OOO님' 우선, 없으면 저장 계정(구 기록) */}
                            {(rec.staffName || rec.createdBy) && (
                              <span className="text-muted-foreground" style={{ flexShrink: 0 }}>
                                {rec.staffName ? `${rec.staffName}님` : rec.createdBy!.split('@')[0]}
                              </span>
                            )}
                            {/* 수령 — 로스팅 날짜·영문명 확정. 남은 게 있으면 밑줄 버튼, 다 끝났으면 날짜(눌러서 수정) */}
                            {(() => {
                              const todo = receiveTodo(rec);
                              return (
                                <button
                                  onClick={() => setReceivingId(rec.id)}
                                  disabled={!canReceive}
                                  className={`tabular ${todo.done || !canReceive ? 'text-muted-foreground' : 'text-foreground'}`}
                                  style={{ background: 'none', border: 'none', cursor: canReceive ? 'pointer' : 'default', fontSize: todo.done ? undefined : 12, flexShrink: 0, padding: 0, textDecoration: todo.done || !canReceive ? 'none' : 'underline' }}
                                  title={!canReceive ? '수령 담당자로 지정된 사람만 기재할 수 있어요 (설정 › 원두 수령 담당)' : todo.done ? `영문명 ${rec.beanEn} — 눌러서 수정·원두카드 다시 요청` : '수령 — 봉투의 로스팅 날짜·영문명 확정 → 원두카드 요청'}
                                >
                                  {rec.roastDate ? `로스팅 ${fmtDate(rec.roastDate)}` : canReceive ? '수령' : '수령 전'}
                                  {rec.roastDate && todo.beanEn && (canReceive ? ' · 영문명 확정' : ' · 영문명 미확정')}
                                  {rec.roastDate && todo.cardRequest && (canReceive ? ' · 원두카드 요청' : ' · 원두카드 요청 전')}
                                </button>
                              );
                            })()}
                            <span className="tabular text-muted-foreground" style={{ flexShrink: 0 }}>
                              원가 {won(rec.purchasePrice)}
                              {/* VAT 포함가로 입력한 기록만 표시 — 무표시 = 별도(구 기록 포함) */}
                              {rec.settings?.vatIncluded && <span style={{ fontSize: 12 }}>·VAT포함</span>}
                            </span>
                            <span className="tabular text-foreground" style={{ flexShrink: 0 }}>
                              재료비 {won(cost)}
                              {older && delta !== 0 && (
                                <span className="tabular text-foreground" style={{ marginLeft: 4 }}>
                                  {delta > 0 ? '▲' : '▼'}{won(Math.abs(delta))}
                                </span>
                              )}
                            </span>
                          </span>
                          <span className="gs-price">
                            {rec.chosenPrice != null && rec.chosenPrice > 0 ? (
                              <span className="tabular text-foreground">
                                책정 판매가 {won(rec.chosenPrice)}
                                <span className="text-muted-foreground"> ({Math.round((cost / rec.chosenPrice) * 100)}%)</span>
                              </span>
                            ) : (
                              <span className="tabular text-muted-foreground">판매 {won(range.low)}~{won(range.high)}</span>
                            )}
                          </span>
                          {kakao.button(rec)}
                          {/* 카드 — 수령 권한이 있으면 디자이너에게 제작 요청(2026-12-11), 그 밖은 카드 화면 링크 그대로 */}
                          {canReceive && !rec.gift && !rec.internal ? (
                            <button
                              onClick={() => setCardReqId(rec.id)}
                              className="text-muted-foreground hover:text-foreground"
                              style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontSize: 12, flexShrink: 0 }}
                              title="원두카드 제작 요청 — 한글·영문 원두명 · 로스팅사 · 노트를 디자이너에게 보내요"
                            >
                              카드
                            </button>
                          ) : (
                            <a
                              href={`/garden/beancard?recordId=${rec.id}`}
                              className="text-muted-foreground hover:text-foreground"
                              style={{ fontSize: 12, flexShrink: 0, textDecoration: 'none' }}
                              title="원두카드 인쇄 (A4 3×3)"
                            >
                              카드
                            </a>
                          )}
                          <button
                            onClick={() => deletePurchase(rec.id)}
                            className="gs-del text-muted-foreground hover:text-foreground"
                            style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 12, padding: 6, margin: -6 }}
                          >
                            ×
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

        {!embedded && kakao.modal}
      </div>
  );
}

// 드롭다운 선택 + '＋ 직접 입력' 폴백 — 명단은 설정(/garden/settings)에서 관리.
// 명단에 없는 값(원두봉투 스캔 결과 등)이 들어오면 자동으로 입력 모드로 전환된다.
function PickOrType({
  value,
  onChange,
  list,
  selectPlaceholder,
  inputPlaceholder,
  optionLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  list: string[];
  selectPlaceholder: string;
  inputPlaceholder: string;
  optionLabel?: (v: string) => string;
}) {
  const [custom, setCustom] = useState(false);
  // 직접 입력한 값이 명단에 추가되면(저장 후) 드롭다운 모드로 복귀
  useEffect(() => {
    if (custom && value && list.includes(value)) setCustom(false);
  }, [custom, value, list]);

  // 명단이 비어 있어도 드롭다운은 항상 노출 — '＋ 직접 입력'으로 새 항목을 넣는다
  const showSelect = !custom && (value === '' || list.includes(value));
  if (showSelect) {
    return (
      <select
        value={value}
        onChange={(e) => {
          if (e.target.value === '__custom') {
            setCustom(true);
            onChange('');
          } else {
            onChange(e.target.value);
          }
        }}
        className="ta-input w-full"
      >
        <option value="">{selectPlaceholder}</option>
        {list.map((n) => (
          <option key={n} value={n}>{optionLabel ? optionLabel(n) : n}</option>
        ))}
        <option value="__custom">＋ 직접 입력</option>
      </select>
    );
  }
  return (
    <div style={{ display: 'flex', gap: 8, minWidth: 0 }}>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={inputPlaceholder}
        className="ta-input"
        style={{ flex: 1, minWidth: 0 }}
      />
      <button
        onClick={() => {
          setCustom(false);
          onChange('');
        }}
        className="ta-btn"
        style={{ height: 'auto', paddingLeft: 10, paddingRight: 10, fontSize: 12, flexShrink: 0 }}
      >
        목록에서 선택
      </button>
    </div>
  );
}

// 권장 구간 하한/상한 조절 화살표 토글
function Field({
  label,
  value,
  onChange,
  step,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step?: string;
}) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1, minWidth: 0 }}>
      <span className="text-caption text-muted-foreground">{label}</span>
      <input
        type="number"
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="ta-input w-full tabular"
      />
    </label>
  );
}
