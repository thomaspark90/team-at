'use client';

import { useCallback, useEffect, useState } from 'react';
import { ADJUST_LABEL, ADJUST_STATUS_LABEL, OVERTIME_REASONS, adjustedShift, fmtDuration, staffDeadline, type Adjustment } from '@/lib/schedule/adjust';
import { fmtMin, fmtSegment } from '@/lib/schedule/time';
import type { Segment } from '@/lib/schedule/types';
import { fmtMd } from '@/lib/teaching/kst';
import { STORES } from '@/lib/types';
import { Chips, MinuteChips, TimeRange, sendAdjust } from './AdjustFields';

// 근무표 아래 「추가근무 기록」(2026-12-29 대표 지시) — 로그인한 근무자 본인이 계획보다 더 일한 날을 남긴다.
// 근무한 날부터 2일 뒤까지(달이 바뀌면 다음 달 1일까지). 운영진이 그날 근무 정리에서 승인하면 실제 근무에 반영된다.
// 직원 명부에 계정이 이어지지 않은 사람에게는 보이지 않는다.
type Day = { date: string; shifts: (Segment & { store: string })[] };
type Mine = { me: { id: number; name: string; stores: string[] } | null; today?: string; days?: Day[]; items?: Adjustment[] };
const AGO = ['오늘', '어제', '2일 전'];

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

  return (
    <section className="ta-panel mb-8 print:hidden">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="text-body">
          추가근무 기록
          <span className="ml-2 text-caption text-muted-foreground">{me.name} · 계획보다 더 일한 날에 남깁니다</span>
        </span>
        <button type="button" className="ta-btn ml-auto" aria-expanded={open} onClick={() => { setOpen(!open); setSent(false); setError(null); }}>
          {open ? '닫기' : '남기기'}
        </button>
      </div>

      {open && (
        <div className="mt-5 space-y-5">
          <Chips label="날짜" items={data.days.map((d) => d.date)} value={day.date} onChange={(d) => { setDate(d); reset(); setSent(false); setError(null); }} text={(d) => `${fmtMd(d)} · ${AGO[data.days!.findIndex((x) => x.date === d)] ?? ''}`} />
          <p className="m-0 text-caption text-muted-foreground">
            {split ? '이 날은 근무 구간이 여럿이라 앱에서 남길 수 없어요. 운영진에게 말해 주세요.' : base ? `계획 ${fmtSegment(base)}` : '이 날은 계획된 근무가 없어요. 근무한 시각을 넣어주세요.'}
            {' · '}이 날은 {fmtMd(staffDeadline(day.date))}까지 남길 수 있어요.
          </p>
          {!split && (
            <>
              {base ? <MinuteChips label="더 일한 시간 (30분 단위)" value={minutes} onChange={setMinutes} /> : <TimeRange start={range[0]} end={range[1]} onChange={(s, e) => setRange([s, e])} />}
              {needStore && <Chips label="지점" items={me.stores} value={store} onChange={setStore} text={(s) => STORES.find((x) => x.id === s)?.short ?? s} />}
              {preview && typeof preview !== 'string' && preview.segment && (
                <p className="m-0 text-caption text-muted-foreground">실제 근무 {fmtMin(preview.segment.start)}–{fmtMin(preview.segment.end)} 로 기록됩니다.</p>
              )}
              <Chips label="사유" items={OVERTIME_REASONS} value={reason} onChange={setReason} />
              <input aria-label="한 줄 메모" className="ta-input w-full" placeholder="한 줄 메모 (선택)" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
              <button type="button" className="ta-btn-primary" disabled={!ready || busy} onClick={submit}>보내기</button>
            </>
          )}
          {error && <p role="alert" className="m-0 text-body ta-tone-bad">{error}</p>}
          {sent && <p className="m-0 text-body ta-tone-ok">보냈어요. 운영진이 확인하면 알림이 옵니다.</p>}
        </div>
      )}

      {items.length > 0 && (
        <ul className="m-0 mt-5 list-none space-y-1 p-0 text-body">
          {items.map((i) => (
            <li key={i.id} className="flex flex-wrap gap-x-3">
              <span className="tabular w-[76px] shrink-0 text-muted-foreground">{fmtMd(i.date)}</span>
              <span>
                {i.kind === 'overtime' ? `추가근무 ${fmtDuration(i.minutes)}` : i.kind === 'off' ? ADJUST_LABEL.off : `${ADJUST_LABEL[i.kind]} ${fmtDuration(i.minutes)}`}
                {i.reason && <span className="text-muted-foreground"> · {i.reason}</span>}
              </span>
              <span className={`ml-auto text-caption ${i.status === 'pending' ? 'ta-tone-warn' : i.status === 'approved' ? 'text-muted-foreground' : 'ta-tone-bad'}`}>
                {i.source === 'editor' ? '운영진 기록' : ADJUST_STATUS_LABEL[i.status]}
                {i.status === 'rejected' && i.decisionNote ? ` · ${i.decisionNote}` : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
