'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { fmtMd, kstToday } from '@/lib/teaching/kst';
import { unfinishedItems } from '@/lib/checklist/logic';
import type { ChecklistCard, ChecklistDay } from '@/lib/checklist/types';
import { SHIFT_LABEL, type ShiftType } from '@/lib/checklist/types';
import { STORES, type StoreId } from '@/lib/types';
import ChecklistCardView from './ChecklistCardView';
import ChecklistDateStrip from './ChecklistDateStrip';
import UnderlineTabs from './UnderlineTabs';
import WorkerPicker from './WorkerPicker';

// 공용 기기(매장 태블릿)는 지점마다 '지금 체크하는 사람'을 한 번 고르고, 바꿀 때까지 그 이름으로 기록한다(2026-12-11).
// 고른 사람은 이 기기에만(localStorage) 날짜와 함께 기억해 새로고침에도 남고, 날이 바뀌면 다시 고른다.
const WORKER_KEY = 'ta.checklist.worker';
type Picked = Partial<Record<StoreId, number>>;
const readPicked = (today: string): Picked => {
  try {
    const v = JSON.parse(localStorage.getItem(WORKER_KEY) ?? 'null');
    return v?.date === today ? (v.picked ?? {}) : {};
  } catch {
    return {};
  }
};

// 체크리스트 화면의 상태만 담당한다. 직원은 자기 지점 장만, 운영진은 전 지점을 본다. 날짜 줄로 지난 날을 누구나 볼 수 있고 체크는 당일만 된다. 항목 관리는 별도 페이지.

const storeLabel = (id: StoreId) => STORES.find((s) => s.id === id)?.label ?? id;

export default function ChecklistBoard({ store: askedStore, onStores }: { store?: StoreId; onStores?: (stores: StoreId[]) => void }) {
  const [shift, setShift] = useState<ShiftType | null>(null);
  const [date, setDate] = useState(() => kstToday());
  const [day, setDay] = useState<ChecklistDay | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [picked, setPicked] = useState<Picked>({});
  const [nudge, setNudge] = useState<StoreId | null>(null); // 이름을 고르지 않고 체크하려 한 지점
  const pickerRefs = useRef<Partial<Record<StoreId, HTMLElement | null>>>({});
  const today = day?.today;
  const lastStore = useRef<StoreId | undefined>(undefined); // 카드가 없는 날로 넘어가도 날짜 줄이 사라지지 않게

  useEffect(() => {
    if (today) setPicked(readPicked(today));
  }, [today]);

  const pick = (store: StoreId, staffId: number | null) => {
    setNudge(null);
    setPicked((cur) => {
      const next = { ...cur };
      if (staffId == null) delete next[store];
      else next[store] = staffId;
      try {
        localStorage.setItem(WORKER_KEY, JSON.stringify({ date: today, picked: next }));
      } catch {
        // 저장이 막힌 브라우저 — 새로고침하면 다시 고른다
      }
      return next;
    });
  };

  const needWorker = (store: StoreId) => {
    setNudge(store);
    pickerRefs.current[store]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const load = useCallback(async () => {
    const r = await fetch(`/api/garden-checklist?date=${date}`, { cache: 'no-store' }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok || !j || j.error) return setError(j?.error ?? '불러오지 못했습니다.');
    setError(null);
    setDay(j);
  }, [date]);

  useEffect(() => {
    load();
  }, [load]);

  const takeOver = async (store: StoreId, shiftType: ShiftType) => {
    setNotice(null);
    const r = await fetch('/api/garden-checklist/crew', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'takeover', store, date: day?.today, shiftType }),
    }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok) return setNotice(j?.error ?? '맡지 못했습니다. 연결을 확인해 주세요.');
    load();
  };

  const replaceCard = (next: ChecklistCard) =>
    setDay((d) =>
      d && { ...d, cards: d.cards.map((c) => (c.store === next.store && c.shiftType === next.shiftType ? next : c)) },
    );

  // 현황 페이지와 같은 짜임(2026-12-11 대표 지시) — 지점은 제목 줄 오른쪽 탭(페이지가 그린다), 조는 밑줄 탭, 한 번에 한 장만 본다.
  const stores = useMemo(() => STORES.map((s) => s.id).filter((id) => day?.cards.some((c) => c.store === id)), [day]);
  const storesKey = stores.join(',');
  useEffect(() => {
    onStores?.(storesKey ? (storesKey.split(',') as StoreId[]) : []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storesKey]);

  if (error) return <p className="ta-error text-body">{error}</p>;
  if (!day) return <p className="text-body text-muted-foreground">불러오는 중</p>;

  const store = (askedStore && stores.includes(askedStore) ? askedStore : stores[0]) ?? lastStore.current;
  lastStore.current = store;
  const storeCards = day.cards.filter((c) => c.store === store);
  // 고른 조가 없으면 아직 제출하지 않은 첫 장(오픈 → 미들 → 마감), 다 제출했으면 마지막 장
  const card = storeCards.find((c) => c.shiftType === shift) ?? storeCards.find((c) => !c.submittedAt && !c.missed) ?? storeCards[storeCards.length - 1] ?? null;
  const pctOf = (c: ChecklistCard) => (c.items.length ? Math.round(((c.items.length - unfinishedItems(c.items, c.checks).length) / c.items.length) * 100) : 0);
  const left = card ? unfinishedItems(card.items, card.checks).length : 0;

  return (
    <div className="space-y-5">
      {storeCards.length > 0 && card && (
        <div className="flex flex-wrap gap-x-8 border-b border-border [&_.fc-index-tab]:-mb-px">
          <UnderlineTabs<ShiftType>
            ariaLabel="조"
            items={storeCards.map((c) => ({ id: c.shiftType, label: `${SHIFT_LABEL[c.shiftType]} ${pctOf(c)}%` }))}
            value={card.shiftType}
            onSelect={setShift}
          />
        </div>
      )}
      {
        <div className="flex items-center gap-2">
          {store && (
            <ChecklistDateStrip
              store={store}
              shiftType={card?.shiftType ?? shift ?? 'open'}
              today={day.today}
              value={date}
              live={card ? { date: card.date, pct: pctOf(card) } : null}
              onChange={(d) => {
                // 날짜를 넘겨도 보던 조가 유지되게 고정한다
                if (card) setShift(card.shiftType);
                setDate(d);
              }}
            />
          )}
          <Link href="/garden/checklist/overview" className="min-h-11 shrink-0 content-center px-1 text-body text-muted-foreground hover:text-foreground">
            기록
          </Link>
          {day.canManageItems && (
            <Link
              href="/garden/checklist/items"
              aria-label="항목 관리"
              title="항목 관리"
              className="flex h-11 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
            >
              <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
            </Link>
          )}
        </div>
      }

        <>
          {date !== day.today && <p className="text-body text-muted-foreground">{fmtMd(date)} 기록 · 지난 날은 보기만 됩니다. 체크는 당일에만 할 수 있습니다.</p>}
          {card && (
            // 요약 — 상자 없이 글자 한 줄(2026-12-11 대표 지시)
            <dl className="flex flex-wrap items-baseline gap-x-6 gap-y-1 text-body">
              <div className="flex items-baseline gap-1.5">
                <dt className="text-caption text-muted-foreground">진행률</dt>
                <dd>{pctOf(card)}%</dd>
              </div>
              <div className="flex items-baseline gap-1.5">
                <dt className="text-caption text-muted-foreground">{card.submittedAt || card.closed || card.missed ? '안 한 항목' : '남은 항목'}</dt>
                <dd>
                  {left}
                  <span className="text-caption text-muted-foreground"> / {card.items.length}개</span>
                </dd>
              </div>
              <div className="flex items-baseline gap-1.5">
                <dt className="text-caption text-muted-foreground">체크 마감</dt>
                <dd className={card.closed ? 'text-amber-600' : ''}>{card.deadline ?? '자정'}</dd>
              </div>
            </dl>
          )}
          {day.editor && day.closedStores.length > 0 && (
            <p className="text-body text-muted-foreground">{day.closedStores.map(storeLabel).join(', ')} 정기 휴무</p>
          )}
          {day.editor && day.unpublishedStores.length > 0 && (
            <p className="text-body text-amber-600">{day.unpublishedStores.map(storeLabel).join(', ')} 이번 주 스케줄이 배포되지 않아 담당을 정하지 못했습니다.</p>
          )}
          {day.editor && day.unlinked.length > 0 && (
            <p className="text-body text-amber-600">로그인 계정이 연결되지 않은 근무자: {day.unlinked.join(', ')} (직원 명부에서 연결)</p>
          )}
          {!day.linked && !day.editor && day.deviceStores.length === 0 && (
            <p className="text-body text-amber-600">근무자 명부에 계정이 연결되어 있지 않습니다. 운영진에게 연결을 요청해 주세요.</p>
          )}
          {(day.linked || day.deviceStores.length > 0) && day.cards.length === 0 && <p className="text-body text-muted-foreground">{date !== day.today ? '이날 체크리스트가 없습니다.' : day.assignment ? '오늘 맡은 체크리스트가 없습니다.' : '오늘 체크리스트가 없습니다.'}</p>}
          {!day.linked && day.editor && day.cards.length === 0 && <p className="text-body text-muted-foreground">이날 체크리스트가 없습니다.</p>}
          {day.canAct &&
            day.deviceStores
              .filter((s) => s === store)
              .map((s) => (
                <WorkerPicker
                  key={s}
                  ref={(el) => {
                    pickerRefs.current[s] = el;
                  }}
                  title={storeLabel(s)}
                  workers={day.workers[s] ?? []}
                  value={picked[s] ?? null}
                  onChange={(id) => pick(s, id)}
                  highlight={nudge === s}
                />
              ))}
          <div>
            {(card ? [card] : []).map((card) => (
              <ChecklistCardView
                key={`${card.store}-${card.shiftType}-${card.date}`}
                card={card}
                canAct={day.canAct && (card.onCrew || day.editor)}
                editor={day.editor}
                assignment={day.assignment}
                today={day.today}
                categories={day.categories.filter((c) => c.store === card.store)}
                device={day.deviceStores.includes(card.store)}
                worker={(day.workers[card.store] ?? []).find((w) => w.id === picked[card.store]) ?? null}
                onNeedWorker={() => needWorker(card.store)}
                onChange={replaceCard}
                onReload={load}
              />
            ))}
          </div>
          {day.takeoverOptions.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {day.takeoverOptions.map((o) => (
                <button key={`${o.store}-${o.shiftType}`} type="button" className="ta-btn" onClick={() => takeOver(o.store, o.shiftType)}>
                  오늘 {storeLabel(o.store)} {SHIFT_LABEL[o.shiftType]} 대신 맡기
                </button>
              ))}
            </div>
          )}
          {notice && <p className="ta-error text-body">{notice}</p>}
        </>
    </div>
  );
}
