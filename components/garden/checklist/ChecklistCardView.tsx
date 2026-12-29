'use client';

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { withCheck } from '@/lib/checklist/check-queue';
import { categoryOf, categoryTabs, groupBySection, LEAD_ONLY_SUBMIT, unfinishedItems } from '@/lib/checklist/logic';
import { type ChecklistCard, type ChecklistCategory, type ChecklistCheck, type ChecklistItem } from '@/lib/checklist/types';
import { STORES } from '@/lib/types';
import Dock from '@/components/ui/Dock';
import CameraCapture from './CameraCapture';
import CategoryTabs from './CategoryTabs';
import Chevron from './Chevron';
import ChecklistSummary from './ChecklistSummary';
import { freqTone } from './freqText';
import CrewEditor from './CrewEditor';
import ItemGuide from './ItemGuide';
import SuggestBox from './SuggestBox';
import { useSwipe } from './useSwipe';

// 체크리스트 한 장 — 항목 체크·사진·제안·확정(2026-12-11: 못 한 사유는 받지 않는다 — 체크하지 않은 항목은 제출 후 '미완료'로 남는다)(진행 상황 확인 후 제출)·책임 넘기기·다시 열기. 읽기 전용(지난날·제출 후)도 같은 화면.
// 공용 기기(device)면 체크·확정·제안 전에 근무자 이름을 골라야 한다 — 고른 사람(worker)은 보드가 지점 단위로 들고 있다(2026-12-11).

const kstTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false });

const FREQ_TAG = (i: ChecklistItem) => (i.frequency === 'daily' ? null : i.frequency === 'weekly' ? '주간' : '월간');

export default function ChecklistCardView({
  card,
  canAct,
  editor,
  assignment = true,
  today,
  categories = [],
  device = false,
  worker = null,
  workerExpired,
  onNeedWorker,
  onCheck,
  checkError,
  onFlush,
  onSubmitted,
  onChange,
  onReload,
  hideTitle,
  submitSlot,
  onConfirming,
}: {
  card: ChecklistCard;
  canAct: boolean; // 오늘 + 그 조 사람(공용 기기는 모든 조)
  editor: boolean;
  assignment?: boolean; // 담당 지정 사용 여부 — 꺼져 있으면 조·책임자 표시와 조 수정을 숨기고 누구나 제출
  today: string;
  categories?: ChecklistCategory[]; // 이 지점의 카테고리 — 헤더 탭(누르거나 좌우로 밀어 넘긴다)
  device?: boolean; // 공용 기기 — 이름을 골라야 기록된다
  worker?: { id: number; name: string } | null; // 지금 체크하는 사람(공용 기기)
  workerExpired?: () => boolean; // 고른 지 5분이 지나 다시 물어야 하는가(공용 기기)
  onNeedWorker?: () => void; // 이름을 고르지 않고 누름 — 보드가 고르기 창으로 안내
  onCheck: (itemId: number, done: boolean) => void; // 체크 · 취소 — 바로 보이고 저장은 뒤에서 한다
  checkError: (itemId: number) => string | undefined; // 저장하지 못해 되돌린 업무의 문구
  onFlush: () => Promise<boolean>; // 저장 중인 체크가 모두 끝날 때까지 기다린다. 실패가 있으면 false
  onSubmitted?: () => void; // 제출을 마쳤다 — 이 장을 계속 보여 준다
  onChange: (update: (cur: ChecklistCard) => ChecklistCard) => void; // 바뀐 부분만 — 그사이 다른 기기에서 온 체크를 덮지 않게
  hideTitle?: boolean; // 화면 머리(ChecklistHero)가 제목을 이미 보여 줄 때
  submitSlot?: HTMLElement | null; // 하단 「오늘 · 주간 · 월간」을 쓰는 지점(2026-12-16) — 바 위의 제출 버튼 자리. undefined 면 바가 없는 지점
  onConfirming?: (on: boolean) => void; // 확인 단계의 하단 버튼과 겹치지 않게 바를 숨긴다
  onReload: () => void; // 조·책임자·제출 상태가 바뀌어 하루치를 다시 읽는다
}) {
  const [error, setError] = useState<string | null>(null);
  const [camera, setCamera] = useState<{ item: ChecklistItem; staffId?: number } | null>(null); // staffId = 카메라를 연 사람 — 찍는 사이 5분이 지나도 그 이름으로
  const [viewPhoto, setViewPhoto] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [editingCrew, setEditingCrew] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [suggesting, setSuggesting] = useState<number | null>(null);
  const [menu, setMenu] = useState<number | null>(null); // 줄 오른쪽 ⋯ 메뉴
  const [suggested, setSuggested] = useState<number[]>([]);

  const [category, setCategory] = useState<number | null>(null);
  const tabs = useMemo(() => categoryTabs(card.items, card.checks, categories), [card.items, card.checks, categories]);
  // 고른 탭이 없거나 사라졌으면(항목이 다 빠진 카테고리) 첫 탭
  const activeTab = tabs.find((t) => t.id === category)?.id ?? tabs[0]?.id ?? null;
  const visibleItems = activeTab == null ? card.items : card.items.filter((i) => categoryOf(i, categories) === activeTab);
  const timed = card.items.some((i) => i.dueTime);
  const swipe = useSwipe((dir) => {
    const at = tabs.findIndex((t) => t.id === activeTab);
    const next = tabs[at + (dir === 'next' ? 1 : -1)];
    if (!next) return;
    setCategory(next.id);
    setSuggesting(null);
  });

  const checkOf = useMemo(() => new Map(card.checks.map((c) => [c.itemId, c])), [card.checks]);
  const remaining = unfinishedItems(card.items, card.checks).length;
  const editable = canAct && !card.submittedAt && !card.closed;
  const docking = !!hideTitle && confirming && editable; // 확인 단계의 버튼이 하단에 떠 있다
  useEffect(() => {
    if (!docking) return;
    onConfirming?.(true);
    return () => onConfirming?.(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docking]);
  const storeLabel = STORES.find((s) => s.id === card.store)?.label ?? card.store;
  const base = { store: card.store, date: card.date, shiftType: card.shiftType, staffId: worker?.id };
  /** 공용 기기인데 이름을 고르지 않았으면 고르기 창으로 보내고 멈춘다 */
  const needsWorker = () => {
    if (!device || (worker && !workerExpired?.())) return false;
    setError('체크하는 사람 이름을 먼저 골라 주세요.');
    onNeedWorker?.();
    return true;
  };

  const merge = (itemId: number, check: ChecklistCheck | null) =>
    onChange((cur) => withCheck(cur, itemId, check));

  const uploadPhoto = async (item: ChecklistItem, staffId: number | undefined, photo: Blob): Promise<string | null> => {
    await onFlush(); // 방금 취소한 저장이 새 사진을 지우지 않게
    const form = new FormData();
    form.append('photo', new File([photo], 'photo.jpg', { type: 'image/jpeg' }));
    form.append('store', card.store);
    form.append('date', card.date);
    form.append('shiftType', card.shiftType);
    form.append('itemId', String(item.id));
    if (staffId) form.append('staffId', String(staffId));
    const r = await fetch('/api/garden-checklist/photo', { method: 'POST', body: form }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok) return j?.error ?? '사진을 올리지 못했습니다. 연결을 확인해 주세요.';
    merge(item.id, j.check);
    setCamera(null);
    return null;
  };

  const submit = async () => {
    setSubmitting(true);
    setError(null);
    // 아직 저장 중인 체크가 '미완료'로 굳지 않게 먼저 다 저장한다
    if (!(await onFlush())) {
      setSubmitting(false);
      setConfirming(false);
      return setError('저장되지 않은 업무가 있어 제출하지 않았습니다. 표시된 업무를 다시 눌러 주세요.');
    }
    const r = await fetch('/api/garden-checklist/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(base),
    }).catch(() => null);
    const j = await r?.json().catch(() => null);
    setSubmitting(false);
    if (!r?.ok) return setError(j?.error ?? '제출하지 못했습니다.');
    setConfirming(false);
    onChange((cur) => ({ ...cur, submittedAt: j.submittedAt, submittedByName: j.submittedByName }));
    onSubmitted?.();
  };

  /** 항목 제안 — 체크와 무관하게 관리 담당·운영진에게 보낸다. 실패하면 문구를 돌려준다. */
  const suggest = async (itemId: number, body: string): Promise<string | null> => {
    const r = await fetch('/api/garden-checklist/suggestions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemId, body, staffId: worker?.id }),
    }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok) return j?.error ?? '보내지 못했습니다. 연결을 확인해 주세요.';
    setSuggesting(null);
    setSuggested((cur) => [...cur, itemId]);
    return null;
  };

  /** 조·책임자·다시 열기처럼 하루치를 다시 읽어야 하는 요청 */
  const act = async (path: string, body: object) => {
    setSubmitting(true);
    setError(null);
    const r = await fetch(`/api/garden-checklist/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...base, ...body }),
    }).catch(() => null);
    const j = await r?.json().catch(() => null);
    setSubmitting(false);
    if (!r?.ok) return setError(j?.error ?? '저장하지 못했습니다. 연결을 확인해 주세요.');
    onReload();
  };

  const tap = (item: ChecklistItem, check?: ChecklistCheck) => {
    if (!editable || submitting) return;
    if (needsWorker()) return;
    setError(null);
    if (check) return onCheck(item.id, false);
    if (item.photoRequired && !card.trial) return setCamera({ item, staffId: worker?.id });
    onCheck(item.id, true);
  };


  const done = card.items.length - remaining;
  const lead = card.members.find((m) => m.id === card.leadId);
  const leadOnly = assignment && LEAD_ONLY_SUBMIT; // 책임자 표시 · 넘기기는 책임자 제출을 켰을 때만
  const canSubmit = !leadOnly || editor || card.isLead || device;
  const live = card.date === today && !card.submittedAt && !card.closed;
  const canSuggest = card.date === today && (card.onCrew || device || editor); // 제출한 뒤에도 오늘은 제안할 수 있다
  const handoffTargets = card.members.filter((m) => m.id !== card.leadId && m.linked);
  return (
    <section>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        {!hideTitle && (
          <h2 className="text-body">
            {storeLabel} {card.shiftName}
          </h2>
        )}
        {card.submittedAt ? (
          <p className={`text-body ${remaining > 0 ? 'ta-tone-warn' : 'ta-tone-ok'}`}>
            제출됨 · {card.submittedByName} {kstTime(card.submittedAt)}
            {remaining > 0 && ` · 미완료 ${remaining}개`}
          </p>
        ) : hideTitle && !card.missed && !card.closed ? null : (
          <p className={`text-body ${card.missed || card.closed ? 'ta-tone-warn' : 'text-muted-foreground'}`}>
            {card.missed && '미제출 · '}
            {card.closed && `기한 ${card.deadline} 지남 · 미제출 · `}
            {done} / {card.items.length}
          </p>
        )}
      </div>
      {assignment && (
        <p className="mt-1 text-caption text-muted-foreground">
          {card.members.length ? `담당 ${card.members.map((m) => (leadOnly && m.id === card.leadId ? `${m.name}(책임)` : m.name)).join(', ')}` : '담당 미정'}
          {live && !canAct && card.members.length > 0 && ' · 보기만 됩니다'}
          {leadOnly && card.isLead && !card.submittedAt && ' · 오늘 내가 책임자입니다'}
        </p>
      )}
      {card.takeovers.map((t) => (
        <p key={`t-${t.name}-${t.at}`} className="text-caption ta-tone-warn">
          직접 맡음: {t.name} · {kstTime(t.at)}
        </p>
      ))}
      {card.reopens.map((x) => (
        <p key={`r-${x.at}`} className="text-caption text-muted-foreground">
          다시 열림: {x.name} · {kstTime(x.at)}
        </p>
      ))}

      {/* 근무표가 없어 담당이 정해지지 않은 날 — 지점 직원이 직접 맡는다. 맡은 사람은 기록에 남는다 */}
      {live && card.canClaim && !canAct && (
        <button type="button" className="ta-btn mt-3 h-12" disabled={submitting} onClick={() => !needsWorker() && act('crew', { action: 'takeover' })}>
          오늘 {card.shiftName} 맡기
        </button>
      )}

      {editable && leadOnly && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          {canSubmit && handoffTargets.length > 0 && (
            <select
              aria-label="책임 넘기기"
              className="ta-input w-[180px]"
              value=""
              disabled={submitting}
              onChange={(e) => e.target.value && act('crew', { action: 'handoff', toStaffId: Number(e.target.value) })}
            >
              <option value="">책임 넘기기</option>
              {handoffTargets.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          )}
          {!card.isLead && card.onCrew && (
            <button type="button" className="min-h-10 text-caption text-muted-foreground" disabled={submitting} onClick={() => act('crew', { action: 'takeover' })}>
              {lead ? `${lead.name} 대신 ` : ''}책임 맡기
            </button>
          )}
        </div>
      )}
      {editor && assignment && card.date >= today && (
        <div className="mt-3">
          <button type="button" className="min-h-10 text-caption text-muted-foreground" onClick={() => setEditingCrew((v) => !v)}>
            조 수정 <Chevron open={editingCrew} />
          </button>
          {editingCrew && (
            <div className="mt-2">
              <CrewEditor store={card.store} date={card.date} shiftType={card.shiftType} onSaved={onReload} />
            </div>
          )}
        </div>
      )}

      {tabs.length > 0 && <CategoryTabs tabs={tabs} value={activeTab} onChange={setCategory} />}

      <div className="mt-5 min-h-40 space-y-12" {...(tabs.length > 1 ? swipe : {})}>
        {groupBySection(visibleItems).map((g) => (
          <div key={g.section}>
            {/* 카테고리 머리 — 설정 화면과 같은 검은 밑줄 한 줄(2026-12-12) */}
            <h3 className="mb-1 border-b border-foreground pb-2 text-body">{g.section}</h3>
            <ul>
              {g.items.map((item) => {
                const check = checkOf.get(item.id);
                const isDone = check?.status === 'done';
                const isSkipped = check?.status === 'skipped';
                const tag = FREQ_TAG(item);
                const failed = checkError(item.id);
                return (
                  <li key={item.id} className="py-1">
                    <div className="flex items-start gap-2">
                      <button
                        type="button"
                        onClick={() => tap(item, check)}
                        disabled={!editable}
                        aria-pressed={!!check}
                        className="flex min-h-12 min-w-0 flex-1 touch-manipulation items-start gap-3 py-2 text-left disabled:cursor-default"
                      >
                        {/* 하는 시각 — 맨 왼쪽(2026-12-11). 시각이 있는 업무가 하나라도 있을 때만 자리를 잡는다 */}
                        {timed && <span className="mt-1 w-10 shrink-0 text-caption tabular-nums text-muted-foreground">{item.dueTime ?? ''}</span>}
                        <span
                          aria-hidden
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-caption ${
                            isDone ? 'bg-tone-ok text-foreground' : isSkipped ? 'bg-tone-warn text-foreground' : 'ring-1 ring-inset ring-muted-foreground/40'
                          }`}
                        >
                          {isDone ? '✓' : isSkipped ? '–' : ''}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={`block text-body ${isDone ? 'text-muted-foreground' : ''}`}>
                            {item.label}
                            {tag && <span className={`ml-2 text-caption ${freqTone(item.frequency)}`}>{tag}</span>}
                            {item.photoRequired && <span className="ml-2 text-caption ta-tone-warn">사진</span>}
                          </span>
                          {failed && <span role="alert" className="block w-fit text-caption ta-tone-bad">{failed}</span>}
                          {(isSkipped || check?.photoExpired) && (
                            <span className="block w-fit text-caption ta-tone-warn">
                              {isSkipped && `못 함: ${check?.skipReason}`}
                              {isSkipped && check?.photoExpired && ' · '}
                              {check?.photoExpired && '사진 보관 기간 지남'}
                            </span>
                          )}
                        </span>
                        {/* 체크한 사람·시각은 오른쪽에 — 체크해도 줄 높이가 바뀌지 않게(2026-12-11) */}
                        {!check && (card.submittedAt || card.missed || card.closed) && <span className="shrink-0 text-caption ta-tone-warn">미완료</span>}
                        {check && (
                          <span className="max-w-[7.5rem] shrink-0 text-right text-caption leading-tight text-muted-foreground">
                            <span className="block truncate">{check.doneByName}</span>
                            <span className="block">{kstTime(check.doneAt)}</span>
                          </span>
                        )}
                      </button>
                      {check?.hasPhoto && card.canSeePhotos && (
                        <button type="button" className="min-h-12 shrink-0 px-2 text-caption text-muted-foreground" onClick={() => setViewPhoto(viewPhoto === check.id ? null : check.id)}>
                          사진
                        </button>
                      )}
                      {canSuggest &&
                        (suggested.includes(item.id) ? (
                          <span className="flex min-h-12 shrink-0 items-center px-2 text-caption"><span className="ta-tone-ok">의견 보냄</span></span>
                        ) : (
                          <div className="relative shrink-0">
                            <button
                              type="button"
                              className="flex min-h-12 w-10 items-center justify-center text-muted-foreground hover:text-foreground"
                              aria-label={`${item.label} 더 보기`}
                              aria-expanded={menu === item.id}
                              onClick={() => setMenu(menu === item.id ? null : item.id)}
                            >
                              <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                                <circle cx="3" cy="8" r="1.1" />
                                <circle cx="8" cy="8" r="1.1" />
                                <circle cx="13" cy="8" r="1.1" />
                              </svg>
                            </button>
                            {menu === item.id && (
                              <div className="absolute right-0 top-11 z-10 rounded-md bg-popover p-1 shadow-float">
                                <button
                                  type="button"
                                  className="min-h-11 whitespace-nowrap px-4 text-body"
                                  onClick={() => {
                                    setMenu(null);
                                    if (needsWorker()) return;
                                    setSuggesting(item.id);
                                  }}
                                >
                                  의견 보내기
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                    </div>
                    {item.detail && (
                      <div className={timed ? 'pl-[5.5rem]' : 'pl-9'}>
                        <ItemGuide text={item.detail} label={item.label} />
                      </div>
                    )}
                    {check?.hasPhoto && viewPhoto === check.id && (
                      // eslint-disable-next-line @next/next/no-img-element -- 권한 검사를 거치는 private 사진 스트림
                      <img src={`/api/garden-checklist/photo?checkId=${check.id}`} alt={`${item.label} 사진`} className="mb-2 mt-1 max-h-96 w-full rounded-md object-contain" />
                    )}
                    {suggesting === item.id && <SuggestBox onSend={(body) => suggest(item.id, body)} onClose={() => setSuggesting(null)} />}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      {error && <p className="ta-error mt-4 text-body">{error}</p>}
      {editable &&
        (confirming ? (
          <ChecklistSummary
            card={card}
            canSubmit={canSubmit}
            submitting={submitting}
            submitterName={device ? (worker?.name ?? null) : null}
            waitingFor={lead?.name ?? null}
            onSubmit={() => !needsWorker() && submit()}
            onClose={() => setConfirming(false)}
            docked={hideTitle}
          />
        ) : hideTitle && submitSlot !== undefined ? (
          // 하단 자리는 바가 쓴다(2026-12-16) — 다 했으면 바 위에 떠오르고, 남았으면 목록 끝에서 남기고 제출한다
          remaining === 0 && card.items.length > 0 ? (
            submitSlot && createPortal(<button type="button" className="ta-fab-sub" onClick={() => setConfirming(true)}>{card.shiftName} 제출하기</button>, submitSlot)
          ) : (
            <button type="button" className="ta-btn mt-10 h-12 w-full" onClick={() => setConfirming(true)} disabled={card.items.length === 0}>
              {card.shiftName} 제출하기 · {remaining}개 남음
            </button>
          )
        ) : hideTitle ? (
          // 2026-12-12 디자인 시스템 v2(D7): 카드 한 장을 볼 때 「체크리스트 완료」는 하단 고정 알약. 전체(여러 장) 보기는 장마다 테두리 알약
          <Dock>
            <button type="button" className="ta-fab" onClick={() => setConfirming(true)} disabled={card.items.length === 0}>
              체크리스트 완료 · {done} / {card.items.length}
            </button>
          </Dock>
        ) : (
          <button type="button" className="ta-btn mt-8 h-12 w-full" onClick={() => setConfirming(true)} disabled={card.items.length === 0}>
            체크리스트 완료 · {done} / {card.items.length}
          </button>
        ))}
      {editor && card.submittedAt && (card.trial || (card.date === today && !card.closed)) && (
        <button type="button" className="mt-5 min-h-11 w-full text-body text-muted-foreground hover:text-foreground disabled:opacity-40" disabled={submitting} onClick={() => act('reopen', {})}>
          다시 열기
        </button>
      )}

      {camera && <CameraCapture title={camera.item.label} onClose={() => setCamera(null)} onUse={(p) => uploadPhoto(camera.item, camera.staffId, p)} />}
    </section>
  );
}
