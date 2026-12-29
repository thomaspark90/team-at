'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CloseButton } from '@/components/nav/CloseLink';
import { ADJUST_LABEL, ADJUST_STATUS_LABEL, OVERTIME_REASONS, adjustedShift, fmtDuration, staffDeadline, type Adjustment } from '@/lib/schedule/adjust';
import { fmtMin, fmtSegment } from '@/lib/schedule/time';
import type { Segment } from '@/lib/schedule/types';
import { fmtMd } from '@/lib/teaching/kst';
import { STORES } from '@/lib/types';
import Chevron from '@/components/garden/checklist/Chevron';
import { TimeRange, sendAdjust } from './AdjustFields';

// 근무표 오른쪽 아래 흰 알약 「추가근무」 → 아래 시트(2026-12-29 대표 선택 C안 — 근무표 위 칸을 없애 근무표가 바로 보이게). 확인 대기 건수는 알약에 붙는다.
// 추가근무 기록(2026-12-29 대표 지시) — 로그인한 근무자 본인이 계획보다 더 일한 날을 남긴다.
// 근무한 날부터 2일 뒤까지(달이 바뀌면 다음 달 1일까지). 운영진이 그날 근무 정리에서 승인하면 실제 근무에 반영된다.
// 직원 명부에 계정이 이어지지 않은 사람에게는 보이지 않는다.
type Day = { date: string; shifts: (Segment & { store: string })[] };
type Mine = { me: { id: number; name: string; stores: string[] } | null; today?: string; days?: Day[]; items?: Adjustment[] };
const AGO = ['오늘', '어제', '2일 전'];
const STEP_MIN = 30;
const MAX_MIN = 240; // 앱에서 남기는 추가 근무는 4시간까지(그보다 길면 운영진이 근무 정리에서 기록)
const STEP = 'flex h-10 w-10 items-center justify-center rounded-full text-body ring-1 ring-inset ring-foreground/20 disabled:opacity-40';

/** 시트의 한 줄 — 라벨 왼쪽, 고른 값(과 그 아래 작은 설명) 오른쪽 */
function Row({ label, sub, children }: { label: string; sub?: string; children: ReactNode }) {
  return (
    <div className="flex min-h-[56px] items-center gap-4 border-b border-border py-2">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="ml-auto min-w-0 text-right">
        <span className="flex items-center justify-end">{children}</span>
        {sub && <span className="block text-caption text-muted-foreground tabular">{sub}</span>}
      </span>
    </div>
  );
}

/** 눌러서 고르는 값 — 보이는 글자 위에 투명한 select 를 덮어 폰의 기본 고르기 창을 쓴다 */
function Pick<T extends string>({ label, value, options, onChange, placeholder }: { label: string; value: T | null; options: { value: T; text: string }[]; onChange: (v: T) => void; placeholder?: string }) {
  const cur = options.find((o) => o.value === value);
  return (
    <span className="relative inline-flex min-h-[40px] items-center">
      <span className={`tabular ${cur ? '' : 'text-muted-foreground'}`}>{cur?.text ?? placeholder}</span>
      <Chevron className="ml-2" />
      <select aria-label={label} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" value={value ?? ''} onChange={(e) => e.target.value && onChange(e.target.value as T)}>
        {!cur && <option value="">{placeholder}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.text}</option>)}
      </select>
    </span>
  );
}

export default function MyOvertime() {
  const [data, setData] = useState<Mine | null>(null);
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState<string | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [range, setRange] = useState<[number | null, number | null]>([null, null]);
  const [store, setStore] = useState<string | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const load = useCallback(() => {
    fetch('/api/garden-schedule/adjustments?mine=1', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { me: null }))
      .then((j: Mine) => {
        setData(j);
        setDate((d) => d ?? j.days?.[0]?.date ?? null);
      })
      .catch(() => setData({ me: null }));
  }, []);
  useEffect(load, [load]);
  if (!data?.me || !data.days?.length) return null;

  const me = data.me;
  const day = data.days.find((d) => d.date === date) ?? data.days[0];
  const split = day.shifts.length > 1;
  const base = day.shifts[0] ?? null;
  const given = range[0] != null && range[1] != null ? { start: range[0], end: range[1] } : null;
  const preview = split ? null : adjustedShift(base, 'overtime', minutes ?? 0, given);
  const needStore = !base && me.stores.length > 1;
  const ready = !split && preview != null && typeof preview !== 'string' && !!reason && (!needStore || !!store);
  const items = data.items ?? [];
  const reset = () => { setMinutes(null); setRange([null, null]); setReason(null); setNote(''); setStore(null); };
  const submit = async () => {
    setBusy(true);
    setError(null);
    const err = await sendAdjust('POST', { date: day.date, minutes: minutes ?? 0, start: range[0], end: range[1], store, reason, note });
    setBusy(false);
    if (err) return setError(err);
    reset();
    setSent(true);
    load();
  };

  const waiting = items.filter((i) => i.status === 'pending').length;
  const close = () => { setOpen(false); setSent(false); setError(null); };

  return (
    <>
      <button type="button" className="ta-fab-sub" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        추가근무
        {waiting > 0 && <span className="tabular rounded-full bg-tone-warn px-1.5 text-caption" aria-label={`확인 대기 ${waiting}건`}>{waiting}</span>}
      </button>
      {open && createPortal(
        <div className="fixed inset-0 z-50 flex items-end justify-center print:hidden" role="dialog" aria-modal="true" aria-label="추가근무">
          <button type="button" aria-label="닫기" className="absolute inset-0 bg-black/30" onClick={close} />
          <div className="relative flex max-h-[90dvh] w-full max-w-[640px] flex-col rounded-t-sheet bg-background px-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3 shadow-float sm:mb-6 sm:rounded-sheet short:max-h-[calc(100dvh-8px)]">
            <div aria-hidden className="mx-auto mb-4 h-1 w-9 shrink-0 rounded-full bg-border short:hidden" />
            <div className="flex shrink-0 items-center justify-between">
              <h3 className="text-title">추가근무</h3>
              <span className="-mr-3"><CloseButton onClick={close} label="닫기" /></span>
            </div>
            <div className="mt-4 min-h-0 flex-1 overflow-y-auto">
              {/* 줄 목록(2026-12-29 대표 선택 C안) — 칸마다 한 줄: 라벨 왼쪽 · 고른 값 오른쪽. 날짜 · 사유는 눌러서 고르고, 시간은 − + 로 30분씩 */}
              <div className="border-t border-foreground">
                <Row label="날짜" sub={split ? undefined : base ? `계획 ${fmtSegment(base)}` : '계획된 근무 없음'}>
                  <Pick label="날짜" value={day.date} options={data.days.map((d, n) => ({ value: d.date, text: `${AGO[n] ?? ''} ${fmtMd(d.date)}`.trim() }))} onChange={(d) => { setDate(d); reset(); setSent(false); setError(null); }} />
                </Row>
                {!split && base && (
                  <Row label="추가 근무 시간" sub={preview && typeof preview !== 'string' && preview.segment ? `실제 ${fmtMin(preview.segment.start)}–${fmtMin(preview.segment.end)}` : '30분 단위'}>
                    <span className={`tabular ${minutes ? '' : 'text-muted-foreground'}`}>{minutes ? fmtDuration(minutes) : '0분'}</span>
                    <span className="ml-3 flex gap-1.5">
                      <button type="button" aria-label="30분 줄이기" className={STEP} disabled={!minutes} onClick={() => setMinutes(minutes && minutes > STEP_MIN ? minutes - STEP_MIN : null)}>−</button>
                      <button type="button" aria-label="30분 늘리기" className={STEP} disabled={(minutes ?? 0) >= MAX_MIN} onClick={() => setMinutes((minutes ?? 0) + STEP_MIN)}>+</button>
                    </span>
                  </Row>
                )}
                {!split && !base && (
                  <div className="border-b border-border py-3"><TimeRange start={range[0]} end={range[1]} onChange={(s, e) => setRange([s, e])} /></div>
                )}
                {!split && needStore && (
                  <Row label="지점">
                    <Pick label="지점" value={store} placeholder="고르기" options={me.stores.map((x) => ({ value: x, text: STORES.find((y) => y.id === x)?.short ?? x }))} onChange={setStore} />
                  </Row>
                )}
                {!split && (
                  <>
                    <Row label="사유">
                      <Pick label="사유" value={reason} placeholder="고르기" options={OVERTIME_REASONS.map((x) => ({ value: x, text: x }))} onChange={setReason} />
                    </Row>
                    <label className="flex min-h-[56px] items-center gap-4 border-b border-border">
                      <span className="shrink-0 text-muted-foreground">메모</span>
                      <input aria-label="한 줄 메모" className="min-w-0 flex-1 bg-transparent text-right text-body outline-none placeholder:text-muted-foreground/70" placeholder="선택" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
                    </label>
                  </>
                )}
              </div>
              <p className="m-0 mt-3 text-caption text-muted-foreground">
                {split ? '이 날은 근무 구간이 여럿이라 앱에서 남길 수 없어요. 운영진에게 말해 주세요.' : `${fmtMd(day.date)} 근무는 ${fmtMd(staffDeadline(day.date))}까지 남길 수 있어요.`}
              </p>
              {!split && <button type="button" className="ta-btn-primary mt-4 h-12 w-full" disabled={!ready || busy} onClick={submit}>보내기</button>}
              {error && <p role="alert" className="m-0 mt-4 text-body ta-tone-bad">{error}</p>}
              {sent && <p className="m-0 mt-4 text-body ta-tone-ok">보냈어요. 운영진이 확인하면 알림이 옵니다.</p>}

              {items.length > 0 && (
                <section className="ta-panel mt-8">
                  <p className="m-0 text-caption text-muted-foreground">{Number(items[0].date.slice(5, 7))}월 기록</p>
                  <ul className="m-0 list-none p-0 text-body">
                    {items.map((i, n) => (
                      <li key={i.id} className={`grid grid-cols-[auto_1fr_auto] items-baseline gap-x-3 py-2.5 ${n ? 'border-t border-border' : ''}`}>
                        <span className="tabular text-muted-foreground">{fmtMd(i.date)}</span>
                        <span className="min-w-0">
                          {i.kind === 'overtime' ? `추가근무 ${fmtDuration(i.minutes)}` : i.kind === 'off' ? ADJUST_LABEL.off : `${ADJUST_LABEL[i.kind]} ${fmtDuration(i.minutes)}`}
                          {(i.reason || (i.status === 'rejected' && i.decisionNote)) && (
                            <span className="block text-caption text-muted-foreground">{[i.reason, i.status === 'rejected' ? i.decisionNote : null].filter(Boolean).join(' · ')}</span>
                          )}
                        </span>
                        <span className="whitespace-nowrap text-caption text-muted-foreground">
                          {i.source === 'editor' ? '운영진 기록' : <span className={i.status === 'pending' ? 'ta-tone-warn' : i.status === 'rejected' ? 'ta-tone-bad' : ''}>{ADJUST_STATUS_LABEL[i.status]}</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
