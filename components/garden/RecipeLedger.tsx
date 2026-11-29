'use client';

import { Fragment, useMemo, useState, type ReactNode } from 'react';
import type { BrewType } from '@/lib/types';
import { restStage, restTitle, type RoastInfo } from '@/lib/garden/roast';
import { restTextClass } from './rest-class';
import LedgerPriceCell from '@/components/garden/LedgerPriceCell';
import type { PurchaseRecord } from '@/lib/types';

// 필터커피 목록(2026-11-03 대표 결정: 시안 C3 '인덱스 + 펼침').
// 2026-11-24 디자인 개선: 흰 바탕·음영 구분, 한 줄 6칸(원두 · 발주→로스팅 · HOT · ICE · 판매가 · 재료비율),
// 재료비/이익 막대와 발주 단가는 펼침으로, 할 일은 「● ○○ 필요」 한 가지 말투로.
// 한 원두 = 한 줄 인덱스 — 날짜는 발주 → 로스팅 → D+N 흐름, ICE·HOT 은 비율(없으면 '레시피 설정 필요'),
// 이익은 재료비/이익 막대(ICE·HOT 평균 도징 기준, 2026-11-03 — 이전엔 HOT 우선). 줄을 누르면 원가 계산 + 기존 카드(수정·이력·보관)가 펼쳐진다.
// 정렬: 최근 발주순(기본) · 이익 높은순 · 로스팅 오래된순. 데이터 가공은 GardenDashboard 가 하고, 여기는 표시만 맡는다.
// 2026-11-29 대표 결정(시안 B): 필터 커피 아카이브(board/ArchiveIndex)와 같은 「인덱스 쪽」 문법으로 —
// 카드·그림자·음영 서랍 없이 묶음 위 검은 괘선 하나, 원두명 뒤 점선, 칸 이름은 맨 위 한 번, 숫자는 가는 웨이트.
// 묶는 기준은 국가가 아니라 지금 단계: 1 설정 필요 → 2 판매 대기 → 3 판매 중. 할 일이 늘 맨 위 묶음이라
// 「설정 필요」 필터와 「설정 필요 먼저」 정렬은 없앴다. 국가는 원두명 옆 작은 글자, 로스터리 · 발주일은 줄의 title 과 펼침에서 본다.
// 모양은 globals.css 의 .fc-index-*(아카이브와 공유) + .fc-ledger-*(이 화면의 칸 구성 · 펼침).

export type LedgerSlot = {
  ratio: string | null; // '1:8.6'
  doseG: number | null;
  waterG: number | null;
  tempC: number | null;
  grind: string | null;
  totalTime: string;
  cost: number | null; // 잔당 재료비(원) — 최신 발주가 g당 원가 × 도징량
  fallback: boolean; // 판교에 레시피가 없어 양재천 레시피를 보여주는 중
};

export type LedgerRow = {
  beanKey: string;
  bean: string;
  country: string;
  roastery?: string;
  orderDate: string | null; // YYYY-MM-DD 또는 ISO
  roast: RoastInfo | null; // 로스팅일 — 미기재면 발주일+1 추정(estimated)
  price: number | null; // 보고 있는 지점의 판매가(원, VAT 포함 소비자가) — 판교는 양재천 책정가에서 구간별 차감
  priceNote: string | null; // 양재천 대비 차액 문구 — 있으면 파생값이라 이 화면에서 수정하지 않는다. 화면에는 표기하지 않는다(2026-11-19 대표 지시)
  purchaseId: string | null; // 판매가가 저장된 최신 발주 기록 — 판매가 칸 인라인 수정 대상
  priceNeeded: boolean; // 발주는 됐는데 판매가가 아직 없다 — '판매가 책정 필요'로 표시하고 '설정 필요' 필터에 잡힌다
  base: { doseG: number; cost: number } | null; // 판단 기준 재료비 — ICE·HOT 도징 중간값(레시피 없는 쪽은 기준값 20g·18g)
  buy: { capacityG: number; price: number; vatIncluded: boolean } | null; // 최신 발주 용량·구매가(입력 그대로)
  ice: LedgerSlot | null;
  hot: LedgerSlot | null;
  hasRecipe: boolean; // ICE·HOT 중 하나라도 있으면 기존 카드 펼침 가능
  waiting: boolean; // 보고 있는 지점에서 판매 대기(필터커피 라인업의 '대기 중') — 묶음 2 · 3 을 가른다
};

type SortKey = 'recent' | 'profit' | 'roast' | 'roastNew';
const SORTS: { id: SortKey; label: string }[] = [
  { id: 'recent', label: '최근 발주순' },
  { id: 'profit', label: '이익 높은순' },
  { id: 'roast', label: '로스팅 오래된순' },
];

const num = (n: number) => Math.round(n).toLocaleString('ko-KR');
const md = (s: string | null) => (s ? s.slice(5, 10).replace('-', '.') : '');
const needs = (r: LedgerRow) => !r.ice || !r.hot || r.priceNeeded;

// 묶음 — 지금 단계. 순서가 곧 화면 순서
const STAGES = [
  { label: '설정 필요', desc: '판매가나 레시피가 비어 있는 원두. 채우면 아래로 내려갑니다.' },
  { label: '판매 대기', desc: '설정은 끝났고 디게싱 중이거나 아직 판매를 시작하지 않은 원두.' },
  { label: '판매 중', desc: '필터커피 라인업에 올라가 있는 원두.' },
] as const;
const stageOf = (r: LedgerRow) => (needs(r) ? 0 : r.waiting ? 1 : 2);
// 막대·정렬 기준 — ICE·HOT 평균 도징 재료비
const baseProfit = (r: LedgerRow) => (r.base && r.price != null ? r.price - r.base.cost : null);
const profitOf = (r: LedgerRow, s: LedgerSlot | null) => (s && r.price != null && s.cost != null ? r.price - s.cost : null);


// 펼침 안 블록 — 왼쪽 이름표 + 오른쪽 내용. 블록 사이는 옅은 음영
function Block({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="ledger-block fc-shade-t" style={{ display: 'grid', gridTemplateColumns: '84px minmax(0, 1fr)', gap: 16, padding: '18px 0' }}>
      <span className="text-caption text-muted-foreground" style={{ paddingTop: 4 }}>{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export default function RecipeLedger({
  rows,
  total,
  storeLabel,
  filters,
  onSetup,
  onSetupBoth,
  onDeleteUnset,
  deleting,
  renderDetail,
  renderOrders,
  renderPricing,
  canEditPrice = false,
  onPriceSaved,
}: {
  rows: LedgerRow[]; // 국가 탭으로 거른 뒤
  total: number; // 원두 전체 수(거르기 전)
  storeLabel: string; // 보고 있는 지점
  filters?: ReactNode; // 국가 탭(전체 · 국가… · 그 외) — 정렬과 한 줄에 놓는다
  onSetup: (row: LedgerRow, bt: BrewType) => void;
  onSetupBoth: (row: LedgerRow) => void; // 레시피가 하나도 없는 원두 — HOT 저장 후 ICE 로 이어짐
  onDeleteUnset: (row: LedgerRow) => void; // 레시피 없는 원두의 발주 기록 삭제
  deleting: string | null;
  renderDetail: (beanKey: string) => ReactNode;
  renderOrders?: (beanKey: string) => ReactNode; // 줄 펼침의 '발주 기록'(LedgerOrders) — 넘기면 레시피 없는 원두도 펼쳐진다
  renderPricing?: (beanKey: string) => ReactNode; // 줄 펼침의 '판매가'(LedgerPricing) — 두 지점 가격·재료비율·책정·공유
  canEditPrice?: boolean; // saleprice 탭 권한 — 판매가 칸을 눌러 바로 수정
  onPriceSaved?: (rec: PurchaseRecord) => void;
}) {
  const [sort, setSort] = useState<SortKey>('recent');
  const [open, setOpen] = useState<Set<string>>(new Set());
  const toggle = (k: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  // 'recent' 는 부모가 넘긴 순서(최신 발주) 그대로 — 묶음으로 나눠도 순서가 유지된다
  const sorted = useMemo(() => {
    if (sort === 'recent') return rows;
    const list = [...rows];
    if (sort === 'profit') list.sort((a, b) => (baseProfit(b) ?? -Infinity) - (baseProfit(a) ?? -Infinity));
    else {
      // 로스팅일 없는 원두는 방향과 상관없이 맨 뒤
      const dir = sort === 'roast' ? 1 : -1; // roast = 오래된순, roastNew = 최신순
      const age = (r: LedgerRow) => r.roast?.days;
      list.sort((a, b) => {
        const x = age(a), y = age(b);
        if (x == null || y == null) return (x == null ? 1 : 0) - (y == null ? 1 : 0);
        return dir * (y - x);
      });
    }
    return list;
  }, [rows, sort]);

  // 레시피가 없는 칸 — 「● 레시피 설정 필요」를 누르면 바로 설정(HOT·ICE 둘 다 없으면 HOT → ICE 순서)
  const needRecipe = (row: LedgerRow, bt: BrewType, both: boolean) => (
    <button
      onClick={(e) => {
        e.stopPropagation();
        if (both) onSetupBoth(row);
        else onSetup(row, bt);
      }}
      className="fc-need text-body"
      title={both ? 'HOT 저장 후 ICE 설정으로 이어져요' : `${bt.toUpperCase()} 레시피 설정`}
    >
      레시피 설정 필요
    </button>
  );

  const slotCell = (row: LedgerRow, bt: BrewType) => {
    const s = row[bt];
    if (!s) return needRecipe(row, bt, false);
    return (
      <span>
        {s.ratio ?? '—'}
        {s.fallback && <span className="text-caption text-muted-foreground" style={{ marginLeft: 6 }}>양재천</span>}
      </span>
    );
  };

  // 재료비율 — 잔당 재료비(ICE·HOT 평균 도징) ÷ 판매가(VAT 포함). 금액은 title 과 펼침에서 본다
  const ratioCell = (row: LedgerRow) => {
    const s = row.base;
    if (!s || row.price == null || row.price <= 0) return <span className="text-muted-foreground">—</span>;
    const pct = Math.round((s.cost / row.price) * 100);
    return (
      <span className="text-muted-foreground" title={`재료비 ${num(s.cost)}원(HOT·ICE 평균 ${s.doseG}g) · 이익 ${num(row.price - s.cost)}원`}>
        {pct}%
      </span>
    );
  };

  // 발주 용량·구매가와 1g당 단가 — 구매가는 입력 그대로(VAT 표기 병기), 1g당 = 구매가 ÷ 구매 용량(로스 반영 전)
  const buyLine = (row: LedgerRow) => {
    const b = row.buy;
    if (!b || b.capacityG <= 0 || b.price <= 0) return null;
    return (
      <div>
        발주 {num(b.capacityG)}g · {num(b.price)}원 · 1g당 {(b.price / b.capacityG).toLocaleString('ko-KR', { maximumFractionDigits: 1 })}원
        <span style={{ opacity: 0.7 }}> (VAT {b.vatIncluded ? '포함' : '별도'})</span>
      </div>
    );
  };

  const costLine = (row: LedgerRow, bt: BrewType) => {
    const s = row[bt];
    if (!s || s.cost == null || s.doseG == null) return null;
    const perG = s.cost / s.doseG;
    const profit = profitOf(row, s);
    return (
      <div key={bt} style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
        <span style={{ width: 28, flexShrink: 0 }}>{bt.toUpperCase()}</span>
        <span>
          {num(perG)}원/g × {s.doseG}g = {num(s.cost)}원
          {profit != null && row.price && (
            <>
              {' → 이익 '}
              <span className="text-foreground">{num(profit)}원</span>
              <span className="text-muted-foreground"> · 재료비율 {Math.round((s.cost / row.price) * 100)}%</span>
            </>
          )}
        </span>
      </div>
    );
  };

  // 레시피 없는 원두의 발주 기록 삭제 — 줄 맨 끝
  const delBtn = (row: LedgerRow) => (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onDeleteUnset(row);
      }}
      disabled={deleting === row.beanKey}
      title="발주 기록 삭제"
      className="fc-txt text-caption"
      style={{ marginLeft: 10 }}
    >
      삭제
    </button>
  );

  // 로스팅 칸 — 날짜(작게) + D+N. 디게싱 중 · 지남만 글자색(알약 없음), 발주일은 title 로
  const roastCell = (row: LedgerRow) => {
    if (!row.roast) return <span className="text-caption text-muted-foreground">로스팅일 없음</span>;
    const stage = restStage(row.roast.days);
    return (
      <span title={`${row.orderDate ? `발주 ${md(row.orderDate)} · ` : ''}${restTitle(row.roast)}`}>
        <span className="text-caption text-muted-foreground" style={{ marginRight: 8 }}>
          {row.roast.estimated ? '~' : ''}
          {md(row.roast.date)}
        </span>
        <span className={stage === 'peak' ? '' : restTextClass[stage]}>D+{row.roast.days}</span>
        {stage === 'resting' && <span className={`text-caption ${restTextClass[stage]}`} style={{ marginLeft: 6 }}>디게싱 중</span>}
      </span>
    );
  };

  const line = (row: LedgerRow, no: string) => {
    const isOpen = open.has(row.beanKey);
    const none = !row.ice && !row.hot;
    // 발주 기록 슬롯이 있으면 레시피가 아직 없는 원두(새 발주)도 펼쳐서 수령·발주를 한다
    const canOpen = row.hasRecipe || !!renderOrders;
    return (
      <Fragment key={row.beanKey}>
        <div
          role={canOpen ? 'button' : undefined}
          tabIndex={canOpen ? 0 : undefined}
          aria-expanded={canOpen ? isOpen : undefined}
          onClick={() => canOpen && toggle(row.beanKey)}
          onKeyDown={(e) => {
            if (!canOpen || e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
            e.preventDefault();
            toggle(row.beanKey);
          }}
          className={`fc-ledger-row ${canOpen ? 'can-open' : ''} ${isOpen ? 'open' : ''}`}
          title={canOpen ? (isOpen ? '접기' : row.hasRecipe ? '펼치기 — 판매가 · 발주 기록 · 레시피(수정 · 이력 · 보관)' : '펼치기 — 판매가 · 발주 기록(수령 · 발주 · 원두카드)') : undefined}
        >
          <span className="fc-index-num tabular text-caption text-muted-foreground">{no}</span>
          <span className="fc-index-lead" title={row.roastery ? `${row.country} · ${row.roastery}` : row.country}>
            <span className="fc-index-name text-body">{row.bean}</span>
            <span className="fc-index-tag text-caption text-muted-foreground">{row.country}</span>
            <span className="fc-index-dots" aria-hidden="true" />
          </span>
          <span className="fc-index-c fc-index-val tabular text-body" data-label="로스팅">{roastCell(row)}</span>
          {none ? (
            <span className="fc-index-c tabular text-body" style={{ gridColumn: 'span 2' }}>{needRecipe(row, 'hot', true)}</span>
          ) : (
            <>
              <span className={`fc-index-c tabular text-body ${row.hot ? 'fc-index-val' : ''}`} data-label="HOT">{slotCell(row, 'hot')}</span>
              <span className={`fc-index-c tabular text-body ${row.ice ? 'fc-index-val' : ''}`} data-label="ICE">{slotCell(row, 'ice')}</span>
            </>
          )}
          {row.priceNeeded ? (
            <span className="fc-index-c fc-ledger-r tabular text-body" style={{ gridColumn: 'span 2' }}>
              <span className="fc-need text-body">판매가 책정 필요</span>
              {none && delBtn(row)}
            </span>
          ) : (
            <>
              {/* 판교 판매가는 양재천 책정가에서 나오는 값 — 수정은 양재천 화면에서만 */}
              <span className="fc-index-c fc-index-val fc-ledger-r tabular text-body" data-label="판매가" title={row.priceNote ? '판매가 수정은 양재천 화면에서' : undefined}>
                <LedgerPriceCell
                  purchaseId={row.purchaseId}
                  price={row.price}
                  canEdit={canEditPrice && !!onPriceSaved && !row.priceNote}
                  onSaved={(rec) => onPriceSaved?.(rec)}
                />
              </span>
              <span className="fc-index-c fc-index-val fc-ledger-r tabular text-body" data-label="재료비율">
                {ratioCell(row)}
                {none && delBtn(row)}
              </span>
            </>
          )}
        </div>

        {/* 펼침 — 판매가 · 발주 기록 · 레시피 세 블록을 같은 틀(왼쪽 이름표 + 오른쪽 내용)로. 서랍 음영 없이 가는 괘선만 */}
        {isOpen && (
          <div className="fc-ledger-open text-body">
            {renderPricing && (
              <Block label="판매가">
                {renderPricing(row.beanKey)}
                {/* 원가 계산 — g당 원가 × 레시피 도징 = 잔당 재료비 (보고 있는 지점 판매가 기준) */}
                {(row.hot?.cost != null || row.ice?.cost != null) && (
                  <div className="text-caption text-muted-foreground" style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 12 }}>
                    {costLine(row, 'hot')}
                    {costLine(row, 'ice')}
                    {buyLine(row)}
                  </div>
                )}
              </Block>
            )}
            {renderOrders && <Block label="발주 기록">{renderOrders(row.beanKey)}</Block>}
            <Block label="레시피">
              {row.hasRecipe ? (
                <div style={{ maxWidth: 900 }}>{renderDetail(row.beanKey)}</div>
              ) : (
                <span className="text-muted-foreground">
                  아직 레시피가 없어요 — 위 줄의 「레시피 설정 필요」를 누르면 HOT → ICE 순서로 만들어요
                </span>
              )}
            </Block>
          </div>
        )}
      </Fragment>
    );
  };

  return (
    <div className="fc-index fc-ledger">
      <div className="fc-index-sec fc-index-head">
        <div className="text-body font-semibold">Index</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
          <p className="text-body" style={{ margin: 0, maxWidth: 460, lineHeight: 1.45, wordBreak: 'keep-all' }}>
            원두 <span className="tabular">{total}</span>종을 지금 단계로 묶었습니다 — 설정 필요 → 판매 대기 → 판매 중, {storeLabel} 기준.
            줄을 누르면 판매가 · 발주 기록 · 레시피가 그 자리에서 펼쳐집니다.
          </p>
          <div className="fc-ledger-tools text-body">
            {filters}
            <div style={{ display: 'flex', gap: '0 16px', flexWrap: 'wrap' }}>
              {SORTS.map((s) => {
                // 로스팅은 누를 때마다 오래된순 ↔ 최신순 전환 (2026-11-03)
                const isRoast = s.id === 'roast';
                const on = isRoast ? sort === 'roast' || sort === 'roastNew' : sort === s.id;
                const label = isRoast && sort === 'roastNew' ? '로스팅 최신순' : s.label;
                return (
                  <button
                    key={s.id}
                    onClick={() => setSort(isRoast ? (sort === 'roast' ? 'roastNew' : 'roast') : s.id)}
                    title={isRoast ? '누를 때마다 오래된순 ↔ 최신순' : '묶음 안에서 정렬'}
                    className={`fc-txt ${on ? 'on' : ''}`}
                    style={{ padding: '4px 0' }}
                  >
                    {label}
                    {isRoast && on && <span style={{ marginLeft: 4, opacity: 0.7 }}>⇅</span>}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* 값 칸 이름 — 맨 위에 한 번만 */}
      <div className="fc-index-cols text-caption text-muted-foreground" aria-hidden="true">
        <span className="fc-index-c">로스팅</span>
        <span className="fc-index-c">HOT</span>
        <span className="fc-index-c">ICE</span>
        <span className="fc-index-c fc-ledger-r">판매가(원)</span>
        <span className="fc-index-c fc-ledger-r" title="잔당 재료비(HOT·ICE 평균 도징) ÷ 판매가(VAT 포함)">재료비율</span>
      </div>

      {STAGES.map((st, i) => {
        const list = sorted.filter((r) => stageOf(r) === i);
        return (
          <section key={st.label} className="fc-index-sec">
            <div>
              <h2 className="text-body font-semibold" style={{ margin: 0, paddingTop: 7, display: 'flex', gap: 10, alignItems: 'baseline' }}>
                <span className="tabular">{i + 1}</span>
                <span className={i === 0 && list.length > 0 ? 'fc-need' : undefined} style={{ fontWeight: 'inherit' }}>{st.label}</span>
                <span className="tabular text-caption font-normal text-muted-foreground">{list.length}</span>
              </h2>
              <p className="text-caption text-muted-foreground" style={{ margin: '6px 0 0', lineHeight: 1.45, wordBreak: 'keep-all' }}>{st.desc}</p>
            </div>
            <div className="fc-index-rows">
              {list.length > 0 ? (
                list.map((row, j) => line(row, `${i + 1}.${j + 1}`))
              ) : (
                <span className="text-caption text-muted-foreground" style={{ gridColumn: '1 / -1', padding: '9px 0' }}>해당하는 원두가 없습니다</span>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
