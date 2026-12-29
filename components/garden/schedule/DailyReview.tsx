'use client';

import { useCallback, useEffect, useState } from 'react';
import SegmentControl from '@/components/nav/SegmentControl';
import { useInitialStore } from '@/lib/garden/home-store-client';
import { ADJUST_KINDS, ADJUST_LABEL, OVERTIME_REASONS, REDUCE_REASONS, adjustedShift, changeText, daysLate, fmtDuration, lateLabel, type AdjustKind, type Adjustment } from '@/lib/schedule/adjust';
import { invalidatePending } from '@/lib/schedule/pending-client';
import { fmtSegment } from '@/lib/schedule/time';
import type { Segment } from '@/lib/schedule/types';
import { addDays, fmtMd, kstToday } from '@/lib/teaching/kst';
import { STORES, type StoreId } from '@/lib/types';
import { Chips, MinuteChips, TimeRange, sendAdjust } from './AdjustFields';

// 스케줄 › 근무 정리(2026-12-29 대표 지시) — 운영진이 그날 마감하면서 한 화면에서 끝낸다.
//  · 근무자가 남긴 추가근무를 승인 · 반려  · 줄어든 근무(일찍 퇴근 · 늦게 출근 · 쉬었음)를 표기  · 2일이 지난 날 · 앱을 안 쓰는 근무자는 대신 기록
// 손대지 않은 사람은 계획대로 일한 것으로 남는다. 다른 날은 위의 날짜를 넘겨서 고친다.
type Row = { staffId: number; name: string; plan: Segment | null; actual: Segment | null; off: boolean; split: boolean; items: Adjustment[] };
type Data = { store: StoreId; date: string; today: string; closed: { by: string; at: string } | null; roster: Row[]; people: { id: number; name: string }[]; past: (Adjustment & { name: string })[] };
const kstYmd = (iso: string) => new Date(new Date(iso).getTime() + 9 * 3600_000).toISOString().slice(0, 10);
const fmtAt = (iso: string) => new Date(iso).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const itemText = (i: Adjustment) => (i.kind === 'off' ? ADJUST_LABEL.off : `${ADJUST_LABEL[i.kind]} ${fmtDuration(i.minutes)}`);

/** 확인 대기 한 건 — 승인 · 반려(사유) */
function Pending({ item, base, onDone }: { item: Adjustment; base: Segment | null; onDone: () => void }) {
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const act = async (action: 'approve' | 'reject') => {
    setBusy(true);
    setError(null);
    const err = await sendAdjust('PATCH', { id: item.id, action, note });
    setBusy(false);
    if (err) return setError(err);
    onDone();
  };
  const late = lateLabel(daysLate(item.date, kstYmd(item.requestedAt)));
  // 계획 있는 날은 지금 근무에 다시 얹어 보여 준다 — 승인하면 이 값으로 들어간다
  const r = adjustedShift(base, item.kind, item.minutes, item.result);
  return (
    <div className="mt-2 space-y-2">
      <p className="m-0 text-body">
        {typeof r === 'string' ? itemText(item) : changeText(base, r)} <b className="font-medium">(+{fmtDuration(item.minutes)})</b>
        {late && <span className="ml-2 text-caption ta-tone-warn">{late}</span>}
      </p>
      {(item.reason || item.note) && <p className="m-0 text-caption text-muted-foreground">{[item.reason, item.note].filter(Boolean).join(' · ')}</p>}
      {rejecting ? (
        <div className="flex flex-wrap items-center gap-2">
          <input aria-label="반려 사유" className="ta-input min-w-0 flex-1" placeholder="반려 사유 (근무자에게 보입니다)" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
          <button type="button" className="ta-btn" disabled={busy || !note.trim()} onClick={() => act('reject')}>반려</button>
          <button type="button" className="fc-txt text-body" onClick={() => setRejecting(false)}>취소</button>
        </div>
      ) : (
        <div className="flex gap-2">
          <button type="button" className="ta-btn" disabled={busy} onClick={() => setRejecting(true)}>반려</button>
          <button type="button" className="ta-btn-primary" disabled={busy} onClick={() => act('approve')}>승인</button>
        </div>
      )}
      {error && <p role="alert" className="m-0 text-caption ta-tone-bad">{error}</p>}
    </div>
  );
}

/** 운영진이 직접 남기는 변동 — 바로 반영된다 */
function RecordForm({ store, date, staffId, base, onDone, onCancel }: { store: StoreId; date: string; staffId: number; base: Segment | null; onDone: () => void; onCancel: () => void }) {
  const [kind, setKind] = useState<AdjustKind>(base ? 'early' : 'overtime');
  const [minutes, setMinutes] = useState<number | null>(null);
  const [range, setRange] = useState<[number | null, number | null]>([null, null]);
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const given = range[0] != null && range[1] != null ? { start: range[0], end: range[1] } : null;
  const r = adjustedShift(base, kind, minutes ?? 0, given);
  const save = async () => {
    setBusy(true);
    setError(null);
    const err = await sendAdjust('POST', { staffId, store, date, kind, minutes: minutes ?? 0, start: range[0], end: range[1], reason: reason ?? '', note });
    setBusy(false);
    if (err) return setError(err);
    onDone();
  };
  return (
    <div className="mt-3 space-y-4 border-t border-border pt-4">
      {base ? (
        <Chips label="무엇이 달랐나요" items={['early', 'late', 'off', 'overtime'] as AdjustKind[]} value={kind} onChange={(k) => { setKind(k); setReason(null); }} text={(k) => ADJUST_LABEL[k]} />
      ) : (
        <p className="m-0 text-caption text-muted-foreground">이 날 근무가 없던 사람입니다. 추가근무(대타)로 기록합니다.</p>
      )}
      {kind !== 'off' && (base ? <MinuteChips label="얼마나 (30분 단위)" value={minutes} onChange={setMinutes} /> : <TimeRange start={range[0]} end={range[1]} onChange={(s, e) => setRange([s, e])} />)}
      {typeof r !== 'string' && <p className="m-0 text-caption text-muted-foreground">{changeText(base, r)} 로 기록됩니다.</p>}
      <Chips label="사유" items={kind === 'overtime' ? OVERTIME_REASONS : REDUCE_REASONS} value={reason} onChange={setReason} />
      <input aria-label="한 줄 메모" className="ta-input w-full" placeholder="한 줄 메모 (선택)" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="flex items-center gap-3">
        <button type="button" className="ta-btn-primary" disabled={busy || typeof r === 'string'} onClick={save}>저장</button>
        <button type="button" className="fc-txt text-body" onClick={onCancel}>취소</button>
      </div>
      <p className="m-0 text-caption text-muted-foreground">운영진이 남긴 기록은 승인 없이 바로 반영되고, 본인에게 알림이 갑니다.</p>
      {error && <p role="alert" className="m-0 text-caption ta-tone-bad">{error}</p>}
    </div>
  );
}

export default function DailyReview() {
  const { store, setStore, ready } = useInitialStore('yangjae');
  const [date, setDate] = useState(kstToday);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<number | null>(null); // 변동 기록을 펼친 사람
  const [adding, setAdding] = useState(''); // 근무가 없던 사람 추가
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    if (!ready) return;
    fetch(`/api/garden-schedule/adjustments?store=${store}&date=${date}`, { cache: 'no-store' })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok || j.error) throw new Error(j.error ?? '불러오지 못했습니다.');
        setData(j as Data);
        setError(null);
      })
      .catch((e: Error) => setError(e.message));
  }, [store, date, ready]);
  useEffect(() => {
    setData(null);
    setEditing(null);
    setAdding('');
    load();
  }, [load]);
  const changed = () => {
    setEditing(null);
    setAdding('');
    invalidatePending();
    load();
  };
  const close = async () => {
    setBusy(true);
    const r = await fetch('/api/garden-schedule/day-close', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ store, date }) }).catch(() => null);
    setBusy(false);
    if (!r?.ok) return setError((await r?.json().catch(() => null))?.error ?? '저장하지 못했습니다.');
    load();
  };
  const today = kstToday();
  const waiting = data?.roster.reduce((n, r) => n + r.items.filter((i) => i.status === 'pending').length, 0) ?? 0;
  const inRoster = new Set(data?.roster.map((r) => r.staffId));
  const addId = Number(adding);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <SegmentControl ariaLabel="지점" items={STORES.map((s) => ({ id: s.id, label: s.short }))} value={store} onSelect={(id) => setStore(id as StoreId)} />
        <div className="flex items-center gap-3 text-body">
          <button type="button" aria-label="전날" className="ta-btn" onClick={() => setDate(addDays(date, -1))}>‹</button>
          <span className="tabular">{fmtMd(date)}{date === today ? ' · 오늘' : ''}</span>
          <button type="button" aria-label="다음 날" className="ta-btn" disabled={date >= today} onClick={() => setDate(addDays(date, 1))}>›</button>
          {date !== today && <button type="button" className="fc-txt text-body" onClick={() => setDate(today)}>오늘로</button>}
        </div>
      </div>

      {error && <p role="alert" className="m-0 text-body ta-tone-bad">{error}</p>}
      {!data && !error && <p className="m-0 text-body text-muted-foreground">불러오는 중…</p>}
      {data && (
        <>
          <section className="ta-panel">
            <p className="m-0 mb-2 text-caption text-muted-foreground">
              {fmtMd(date)} 근무 {data.roster.length}명{waiting > 0 ? ` · 추가근무 확인 대기 ${waiting}건` : ''}
              {data.closed && <span className="ml-2 ta-tone-ok">정리 끝 · {fmtAt(data.closed.at)}</span>}
            </p>
            {data.roster.length === 0 && <p className="m-0 text-body text-muted-foreground">이 날 근무 기록이 없습니다.</p>}
            {data.roster.map((r) => {
              const base = r.off ? null : (r.actual ?? r.plan);
              const pend = r.items.filter((i) => i.status === 'pending');
              const done = r.items.filter((i) => i.status === 'approved');
              return (
                <div key={r.staffId} className="border-t border-border py-4 first:border-t-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="text-title">{r.name}</span>
                    <span className="text-caption text-muted-foreground">
                      {r.plan ? `계획 ${fmtSegment(r.plan)}` : '계획 없음'}
                      {r.off ? ' → 쉬었음' : r.actual ? ` → 실제 ${fmtSegment(r.actual)}` : ' · 계획대로'}
                      {done.length > 0 && ` · ${done.map(itemText).join(', ')}`}
                    </span>
                    {r.split ? (
                      <span className="ml-auto text-caption text-muted-foreground">구간이 여럿 — 근무표에서 고치기</span>
                    ) : (
                      editing !== r.staffId && <button type="button" className="ta-btn ml-auto" onClick={() => setEditing(r.staffId)}>변동 기록</button>
                    )}
                  </div>
                  {pend.map((i) => <Pending key={i.id} item={i} base={base} onDone={changed} />)}
                  {editing === r.staffId && <RecordForm store={store} date={date} staffId={r.staffId} base={base} onDone={changed} onCancel={() => setEditing(null)} />}
                </div>
              );
            })}
            <div className="border-t border-border pt-4">
              <div className="flex flex-wrap items-center gap-3">
                <select aria-label="근무가 없던 사람 추가" className="ta-input w-[190px]" value={adding} onChange={(e) => setAdding(e.target.value)}>
                  <option value="">＋ 근무가 없던 사람 기록</option>
                  {data.people.filter((p) => !inRoster.has(p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                {!data.closed && <button type="button" className="ta-btn-primary ml-auto" disabled={busy || waiting > 0} title={waiting > 0 ? '확인 대기 중인 추가근무를 먼저 처리해 주세요' : undefined} onClick={close}>정리 끝</button>}
              </div>
              {adding && <RecordForm key={adding} store={store} date={date} staffId={addId} base={null} onDone={changed} onCancel={() => setAdding('')} />}
              <p className="m-0 mt-3 text-caption text-muted-foreground">손대지 않은 사람은 계획대로 일한 것으로 남습니다. 지난 날은 위의 ‹ 로 넘겨서 기록합니다.</p>
            </div>
          </section>

          {data.past.length > 0 && (
            <section className="ta-panel">
              <p className="m-0 mb-2 text-caption text-muted-foreground">확인 대기 중인 다른 날 {data.past.length}건</p>
              {data.past.map((i) => (
                <div key={i.id} className="border-t border-border py-4 first:border-t-0">
                  <div className="flex flex-wrap items-center gap-x-3">
                    <span className="text-title">{i.name}</span>
                    <button type="button" className="fc-txt text-body" onClick={() => setDate(i.date)}>{fmtMd(i.date)} 열기 ›</button>
                  </div>
                  <p className="m-0 mt-1 text-caption text-muted-foreground">
                    추가근무 {fmtDuration(i.minutes)}{i.result ? ` · 실제 ${fmtSegment(i.result)}` : ''}{i.reason ? ` · ${i.reason}` : ''} · {lateLabel(daysLate(i.date, kstYmd(i.requestedAt))) || '당일 기록'}
                  </p>
                </div>
              ))}
            </section>
          )}
        </>
      )}
    </div>
  );
}
