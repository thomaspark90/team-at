'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { fmtMd, kstToday } from '@/lib/teaching/kst';
import { draftCheck, overlayCards, withCheck } from '@/lib/checklist/check-queue';
import { unfinishedItems } from '@/lib/checklist/logic';
import { hasPeriod, type PeriodCheck, type PeriodData, type PeriodTask } from '@/lib/checklist/period';
import type { ChecklistCard, ChecklistCheck, ChecklistDay } from '@/lib/checklist/types';
import type { ShiftType } from '@/lib/checklist/types';
import { STORES, type StoreId } from '@/lib/types';
import { fetchHomeStore } from '@/lib/garden/home-store-client';
import ChecklistCardView from './ChecklistCardView';
import ChecklistDateStrip from './ChecklistDateStrip';
import ChecklistHero from './ChecklistHero';
import PeriodBar, { type BarCount, type BoardTab } from './PeriodBar';
import PeriodPanel from './PeriodPanel';
import { useCheckQueue } from './useCheckQueue';
import { usePeriod } from './usePeriod';
import { useWorkerSession } from './useWorkerSession';
import WorkerPicker from './WorkerPicker';

// 체크리스트 화면의 상태만 담당한다. 누구나 전 지점 · 전 조를 보고, 체크는 그날 그 조 사람만 한다(2026-12-15). 공용 기기는 이름을 고르면 모든 조를 체크한다(2026-12-16). 다른 기기의 체크는 30초마다 가져온다. 날짜 줄로 지난 날을 누구나 볼 수 있고 체크는 당일만 된다. 항목 관리는 별도 페이지.

const storeLabel = (id: StoreId) => STORES.find((s) => s.id === id)?.label ?? id;

const toCardCheck = (t: PeriodTask, c: PeriodCheck): ChecklistCheck => ({ id: c.id, itemId: t.itemId, status: 'done', skipReason: null, hasPhoto: c.hasPhoto, photoExpired: c.photoExpired, photoTakenAt: null, doneByName: c.byName, doneAt: c.doneAt });

/** 오늘 업무는 지금 화면의 장이 기준 — 오늘 목록에서 방금 한 체크가 주간 · 월간 숫자에도 바로 보이게 */
function withToday(data: PeriodData, day: ChecklistDay | null, cards: ChecklistCard[]): PeriodData {
  if (!day || day.date !== data.today) return data;
  const sync = (t: PeriodTask): PeriodTask => {
    const card = t.due === data.today ? cards.find((c) => c.store === data.store && c.shiftType === t.shiftType) : undefined;
    if (!card || t.check?.pending || t.check?.source === 'late') return t;
    const c = card.checks.find((x) => x.itemId === t.itemId && x.status === 'done');
    if (!c) return t.check ? { ...t, check: null } : t;
    if (t.check) return t;
    return { ...t, check: { id: c.id, source: 'run', byName: c.doneByName, doneAt: c.doneAt, doneOn: data.today, hasPhoto: c.hasPhoto, photoExpired: c.photoExpired, clearable: !card.submittedAt && !card.closed } };
  };
  return { ...data, week: { ...data.week, tasks: data.week.tasks.map(sync) }, month: { ...data.month, tasks: data.month.tasks.map(sync) } };
}

export default function ChecklistBoard({ store: askedStore, onStores }: { store?: StoreId; onStores?: (stores: StoreId[], mine: StoreId | null) => void }) {
  const [shift, setShift] = useState<ShiftType | 'all' | null>(null); // 'all' = 그 지점의 모든 조를 이어서 본다(2026-12-11)
  const [date, setDate] = useState(() => kstToday());
  const [day, setDay] = useState<ChecklistDay | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nudge, setNudge] = useState<StoreId | null>(null); // 이름을 고르지 않고 체크하려 한 지점
  const pickerRefs = useRef<Partial<Record<StoreId, HTMLElement | null>>>({});
  const today = day?.today;
  const worker = useWorkerSession(today); // 공용 기기에서 지금 체크하는 사람 — 5분 동안 체크가 없으면 다시 묻는다
  const [home, setHome] = useState<StoreId | null | undefined>(undefined); // 오늘 근무 지점(undefined = 묻는 중)
  useEffect(() => {
    let live = true;
    fetchHomeStore().then((s) => live && setHome(s));
    return () => {
      live = false;
    };
  }, []);
  // 하단 「오늘 · 주간 · 월간」(2026-12-16) — 쓰는 지점(PERIOD_STORES)에서만
  const [tab, setTab] = useState<BoardTab>('today');
  const [confirming, setConfirming] = useState(false);
  const [submitSlot, setSubmitSlot] = useState<HTMLElement | null>(null);
  const todayCount = useRef<BarCount | null>(null); // 지난 날을 보는 동안에도 바에는 오늘 숫자
  const lastStore = useRef<StoreId | undefined>(undefined); // 카드가 없는 날로 넘어가도 날짜 줄이 사라지지 않게

  const pick = (store: StoreId, staffId: number | null) => {
    setNudge(null);
    worker.pick(store, staffId);
  };

  const needWorker = (store: StoreId) => {
    setNudge(store);
    pickerRefs.current[store]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  // 저장할 때마다 올린다 — 저장 전에 떠난 조회가 늦게 도착해 방금 한 체크를 지우지 않게
  const version = useRef(0);
  const load = useCallback(async (quiet = false) => {
    const at = version.current;
    const r = await fetch(`/api/garden-checklist?date=${date}`, { cache: 'no-store' }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (quiet && (version.current !== at || !r?.ok || !j || j.error)) return; // 뒤에서 가져오다 실패하면 보던 화면 그대로
    if (!r?.ok || !j || j.error) return setError(j?.error ?? '불러오지 못했습니다.');
    setError(null);
    setDay(j);
    // 켜 둔 채 날이 바뀌면 오늘로 넘긴다(매장 태블릿)
    if (quiet && shownToday.current && j.today !== shownToday.current && date === shownToday.current) {
      setDate(j.today);
      setShift(null); // 어제 보던 조에 머물지 않게
    }
    shownToday.current = j.today;
  }, [date]);
  const shownToday = useRef<string | null>(null);

  useEffect(() => {
    version.current++; // 날짜를 넘기면 앞 날짜의 조회는 버린다
    load();
  }, [load]);

  // 다른 기기의 체크 가져오기 — 오늘을 보고 있고 화면이 켜져 있을 때만. 화면으로 돌아오면 바로
  const viewingToday = !!today && date === today;
  useEffect(() => {
    if (!viewingToday) return;
    const tick = () => document.visibilityState === 'visible' && void load(true);
    const timer = setInterval(tick, 30_000);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('focus', tick);
    };
  }, [viewingToday, load]);

  const updateCard = (of: Pick<ChecklistCard, 'store' | 'date' | 'shiftType'>, update: (cur: ChecklistCard) => ChecklistCard) => {
    version.current++;
    setDay((d) => d && d.date === of.date ? { ...d, cards: d.cards.map((c) => (c.store === of.store && c.shiftType === of.shiftType ? update(c) : c)) } : d);
  };

  // 체크는 누르는 즉시 보이고 저장은 뒤에서 한다(2026-12-16)
  const checks = useCheckQueue(
    (of, itemId, check) => updateCard(of, (cur) => withCheck(cur, itemId, check)),
    () => void load(true),
  );
  const cards = useMemo(() => overlayCards(day?.cards ?? [], checks.pending), [day, checks.pending]);

  // 현황 페이지와 같은 짜임(2026-12-11 대표 지시) — 지점은 제목 줄 오른쪽 탭(페이지가 그린다), 조는 밑줄 탭, 한 번에 한 장만 본다.
  const stores = useMemo(() => STORES.map((s) => s.id).filter((id) => day?.cards.some((c) => c.store === id)), [day]);
  const storesKey = stores.join(',');
  // 처음 여는 지점 — 공용 기기의 지점, 오늘 내가 담당인 지점(둘이면 지금 근무 지점), 근무표 · 소속 지점 순
  const crewStores = day?.cards.filter((c) => c.onCrew).map((c) => c.store) ?? [];
  const homeHere = home && stores.includes(home) ? home : null;
  const mine = day?.deviceStores.find((s) => stores.includes(s)) ?? (homeHere && crewStores.includes(homeHere) ? homeHere : crewStores[0]) ?? homeHere ?? null;
  useEffect(() => {
    onStores?.(storesKey ? (storesKey.split(',') as StoreId[]) : [], mine);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storesKey, mine]);

  // 휴무일처럼 오늘 장이 없어도 주간 · 월간은 볼 수 있게 지점을 정한다
  const shownStore: StoreId | undefined = !day || home === undefined ? undefined : (askedStore && stores.includes(askedStore) ? askedStore : (mine ?? stores[0])) ?? lastStore.current ?? (askedStore ?? day?.deviceStores[0] ?? home ?? 'pangyo');
  const tabbed = !!shownStore && hasPeriod(shownStore);
  const period = usePeriod(shownStore, tabbed, (t, check) => {
    // 오늘 업무를 주간 · 월간에서 체크하면 그 조의 장에도 바로 — 제출 뒤에 한 기록(late)은 장을 바꾸지 않는다
    if (!shownStore || t.due !== today || (check && check.source !== 'run')) return;
    updateCard({ store: shownStore, date: t.due, shiftType: t.shiftType }, (cur) => (cur.submittedAt ? cur : withCheck(cur, t.itemId, check && toCardCheck(t, check))));
  });
  const periodData = useMemo(() => period.data && withToday(period.data, day, cards), [period.data, day, cards]);

  if (error) return <p className="ta-error text-body">{error}</p>;
  if (!day || home === undefined) return <p className="text-body text-muted-foreground">불러오는 중</p>;

  const store = (askedStore && stores.includes(askedStore) ? askedStore : (mine ?? stores[0])) ?? lastStore.current;
  lastStore.current = store;
  const storeCards = cards.filter((c) => c.store === store);
  const workerId = store ? worker.workerOf(store) : undefined;
  /** 체크할 수 있는 장 — 내 조. 공용 기기는 이름만 고르면 모든 조(2026-12-16). 고르기 전에 누르면 고르기로 안내한다 */
  const canCheck = (c: ChecklistCard) => {
    if (c.trial) return true; // 시험 체크 — 날짜 · 조를 따지지 않는다
    if (!day.canAct) return false;
    return c.onCrew || day.deviceStores.includes(c.store);
  };
  /** 처음 펼칠 내 장 — 공용 기기는 고른 사람이 오늘 담당인 조 */
  const isMine = (c: ChecklistCard) => (day.deviceStores.includes(c.store) ? c.members.some((m) => m.id === workerId) : canCheck(c));
  // 고른 조가 없으면 내가 아직 제출하지 않은 첫 장, 다 제출했으면 제출한 내 장(2026-12-16 — 남의 조로 넘어가지 않게), 그다음 아직 제출하지 않은 첫 장(오픈 → 미들 → 마감), 다 제출했으면 마지막 장
  const card = storeCards.find((c) => c.shiftType === shift) ?? storeCards.find((c) => isMine(c) && !c.submittedAt) ?? storeCards.filter(isMine).pop() ?? storeCards.find((c) => !c.submittedAt && !c.missed) ?? storeCards[storeCards.length - 1] ?? null;
  const pctOf = (c: ChecklistCard) => (c.items.length ? Math.round(((c.items.length - unfinishedItems(c.items, c.checks).length) / c.items.length) * 100) : 0);
  // 전체 — 조가 둘 이상일 때만. 숫자는 조를 합치고, 아래에는 조마다 한 장씩 이어서 보여 준다(제출은 조별로 따로).
  const all = shift === 'all' && storeCards.length > 1;
  const shown = all ? storeCards : card ? [card] : [];
  const total = shown.reduce((n, c) => n + c.items.length, 0);
  const left = shown.reduce((n, c) => n + unfinishedItems(c.items, c.checks).length, 0);
  const pct = total ? Math.round(((total - left) / total) * 100) : 0;

  if (day.date === day.today) todayCount.current = { done: total - left, total };
  const countOf = (p: 'week' | 'month'): BarCount | null => periodData && { done: periodData[p].tasks.filter((t) => t.check).length, total: periodData[p].tasks.length };
  const selectTab = (t: BoardTab) => {
    if (t === 'today') setDate(day.today); // 지난 날을 보다가 눌러도 오늘로
    setTab(t);
    window.scrollTo(0, 0);
  };
  const bar = tabbed && !confirming && <PeriodBar value={tab} counts={{ today: todayCount.current, week: countOf('week'), month: countOf('month') }} onSelect={selectTab} onSlot={setSubmitSlot} />;

  const links = (
    <>
      {/* 기록(현황) — 막대 세 개 아이콘(2026-12-11 시안 B). 설정 아이콘과 같은 선 굵기 */}
      <Link href="/garden/checklist/overview" aria-label="기록 보기" title="기록 보기" className="flex h-11 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:text-foreground">
        <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
          <path d="M6 20v-6M12 20V5M18 20v-9" />
        </svg>
      </Link>
      {day.canManageItems && (
        <Link
          href="/garden/checklist/items"
          aria-label="체크리스트 설정"
          title="체크리스트 설정"
          className="flex h-11 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
        >
          <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
          <path d="M4 8h9M19 8h1M4 16h1M11 16h9" />
          <circle cx="16" cy="8" r="2.4" />
          <circle cx="8" cy="16" r="2.4" />
        </svg>
        </Link>
      )}
    </>
  );

  /** 공용 기기의 이름 고르기 — 오늘 · 주간 · 월간이 같이 쓴다 */
  const workerPicker = (s: StoreId | undefined) =>
    s &&
    day.deviceStores.includes(s) && (
      <WorkerPicker
        key={s}
        ref={(el) => {
          pickerRefs.current[s] = el;
        }}
        title={storeLabel(s)}
        workers={day.workers[s] ?? []}
        value={worker.workerOf(s) ?? null}
        onChange={(id) => {
          if (id != null && card?.submittedAt) setShift(null); // 제출한 장을 보던 중이면 고른 사람의 조로
          pick(s, id);
        }}
        highlight={nudge === s}
      />
    );

  if (tabbed && tab !== 'today') {
    const isDevice = day.deviceStores.includes(shownStore);
    const who = isDevice ? (day.workers[shownStore] ?? []).find((w) => w.id === worker.workerOf(shownStore)) : undefined;
    return (
      <div className="space-y-5">
        {workerPicker(shownStore)}
        {period.error && <p className="ta-error text-body">{period.error}</p>}
        {!periodData && !period.error && <p className="text-body text-muted-foreground">불러오는 중</p>}
        {periodData && (
          <PeriodPanel
            key={tab}
            data={periodData}
            period={tab}
            storeLabel={stores.length > 1 ? null : storeLabel(shownStore)}
            failed={period.failed}
            canCheck={() => {
              if (!isDevice || (who && !worker.expired(shownStore))) return true;
              needWorker(shownStore);
              return false;
            }}
            workerId={who?.id}
            onTap={(t) => {
              worker.touch(shownStore);
              void period.toggle(t, { name: who?.name ?? day.myName, staffId: who?.id }, periodData.today);
            }}
            onPhoto={(t, photo, staffId) => {
              worker.touch(shownStore);
              return period.upload(t, photo, staffId);
            }}
            actions={links}
          />
        )}
        {bar}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {card ? (
        <ChecklistHero<ShiftType | 'all'>
          storeLabel={stores.length > 1 ? null : storeLabel(card.store)}
          pct={pct}
          // 라벨은 「업무」 하나(2026-12-11 대표 지시) — 값은 한 것 / 전체
          leftLabel="업무"
          left={total - left}
          total={total}
          deadline={card.deadline ?? null}
          closed={!!card.closed}
          shifts={[...(storeCards.length > 1 ? [{ id: 'all' as const, label: '전체' }] : []), ...storeCards.map((c) => ({ id: c.shiftType, label: c.shiftName }))]}
          shift={all ? 'all' : card.shiftType}
          onShift={setShift}
          actions={links}
        />
      ) : (
        <div className="flex items-center justify-end">{links}</div>
      )}
      {store && (
        <ChecklistDateStrip
          store={store}
          shiftType={card?.shiftType ?? 'open'}
          today={day.today}
          value={date}
          live={card && !all ? { date: card.date, pct: pctOf(card) } : null}
          onChange={(d) => {
            // 날짜를 넘겨도 보던 조가 유지되게 고정한다
            if (card && !all) setShift(card.shiftType);
            setDate(d);
          }}
        />
      )}

        <>
          {date !== day.today && !shown.some((c) => c.trial) && <p className="text-body text-muted-foreground">{fmtMd(date)} 기록 · 지난 날은 보기만 됩니다. 체크는 당일에만 할 수 있습니다.</p>}
          {day.editor && day.closedStores.length > 0 && (
            <p className="text-body text-muted-foreground">{day.closedStores.map(storeLabel).join(', ')} 정기 휴무</p>
          )}
          {day.editor && day.unpublishedStores.length > 0 && (
            <p className="text-body ta-tone-warn">{day.unpublishedStores.map(storeLabel).join(', ')} 오늘 근무표가 없어 담당이 정해지지 않았습니다. 스케줄을 배포하거나 아래 「조 수정」에서 정해 주세요.</p>
          )}
          {day.editor && day.unlinked.length > 0 && (
            <p className="text-body ta-tone-warn">로그인 계정이 연결되지 않은 근무자: {day.unlinked.join(', ')} (직원 명부에서 연결)</p>
          )}
          {!day.linked && !day.editor && day.deviceStores.length === 0 && (
            <p className="text-body ta-tone-warn">근무자 명부에 계정이 연결되어 있지 않습니다. 운영진에게 연결을 요청해 주세요.</p>
          )}
          {(day.linked || day.deviceStores.length > 0) && day.cards.length === 0 && <p className="text-body text-muted-foreground">{date !== day.today ? '이날 체크리스트가 없습니다.' : '오늘 체크리스트가 없습니다.'}</p>}
          {!day.linked && day.editor && day.cards.length === 0 && <p className="text-body text-muted-foreground">이날 체크리스트가 없습니다.</p>}
          {day.canAct && workerPicker(store)}
          <div className={all ? 'space-y-16' : undefined}>
            {shown.map((card) => (
              <ChecklistCardView
                hideTitle={!all}
                key={`${card.store}-${card.shiftType}-${card.date}`}
                card={card}
                canAct={canCheck(card)}
                editor={day.editor}
                assignment={day.assignment}
                today={day.today}
                categories={day.categories.filter((c) => c.store === card.store)}
                device={day.deviceStores.includes(card.store)}
                worker={(day.workers[card.store] ?? []).find((w) => w.id === worker.workerOf(card.store)) ?? null}
                onNeedWorker={() => needWorker(card.store)}
                onCheck={(itemId, done) => {
                  const { store, date, shiftType } = card;
                  const who = day.deviceStores.includes(store) ? (day.workers[store] ?? []).find((w) => w.id === worker.workerOf(store)) : undefined;
                  worker.touch(store);
                  checks.save({ card: { store, date, shiftType }, itemId, check: done ? draftCheck(itemId, who?.name ?? day.myName, new Date()) : null, staffId: who?.id });
                }}
                checkError={(itemId) => checks.failedOf(card, itemId)}
                onFlush={() => {
                  worker.touch(card.store); // 사진 올리기 · 제출도 체크로 친다
                  return checks.flush(card);
                }}
                workerExpired={() => worker.expired(card.store)}
                onChange={(update) => updateCard(card, update)}
                onSubmitted={() => {
                  if (all) return;
                  void period.reload(true); // 제출하면 남은 업무를 나중 기록으로 남긴다
                  setShift(card.shiftType); // 제출한 조에 머물러 「제출됨」을 보여 준다
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onReload={load}
                submitSlot={tabbed ? submitSlot : undefined}
                onConfirming={setConfirming}
              />
            ))}
          </div>
        </>
      {bar}
    </div>
  );
}
