'use client';

import { useCallback, useEffect, useState } from 'react';
import Dock from '@/components/ui/Dock';
import SegmentControl from '@/components/nav/SegmentControl';
import { useInitialStore } from '@/lib/garden/home-store-client';
import { ADJUST_LABEL, OVERTIME_REASONS, REDUCE_REASONS, adjustedShift, daysLate, fmtDuration, lateLabel, type AdjustKind, type Adjustment } from '@/lib/schedule/adjust';
import { invalidatePending } from '@/lib/schedule/pending-client';
import { fmtClockSegment } from '@/lib/schedule/time';
import type { Segment } from '@/lib/schedule/types';
import { addDays, fmtMd, kstToday } from '@/lib/teaching/kst';
import { STORES, type StoreId } from '@/lib/types';
import { NoteRow, Pick, Row, Stepper, TimeRow, sendAdjust } from './AdjustFields';
import Pending from './PendingAdjust';

// 스케줄 › 근무 정리(2026-12-29 대표 지시) — 운영진이 그날 마감하면서 한 화면에서 끝낸다.
//  · 근무자가 남긴 추가근무를 승인 · 반려  · 줄어든 근무(일찍 퇴근 · 늦게 출근 · 쉬었음)를 표기  · 2일이 지난 날 · 앱을 안 쓰는 근무자는 대신 기록
// 손대지 않은 사람은 계획대로 일한 것으로 남는다. 다른 날은 위의 날짜를 넘겨서 고친다.
type Row = { staffId: number; name: string; plan: Segment | null; actual: Segment | null; off: boolean; split: boolean; items: Adjustment[] };
type Data = { store: StoreId; date: string; today: string; closed: { by: string; at: string } | null; roster: Row[]; people: { id: number; name: string }[]; past: (Adjustment & { name: string })[] };
const kstYmd = (iso: string) => new Date(new Date(iso).getTime() + 9 * 3600_000).toISOString().slice(0, 10);
const fmtAt = (iso: string) => new Date(iso).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const itemText = (i: Adjustment) => (i.kind === 'off' ? ADJUST_LABEL.off : `${ADJUST_LABEL[i.kind]} ${fmtDuration(i.minutes)}`);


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
    <div className="mt-3">
      {/* 줄 목록 — 근무자 시트와 같은 모양(2026-12-29 대표 지시): 무엇이 달랐나 → 계획 → 얼마나 → 실제 → 사유 → 메모 */}
      <div className="border-t border-foreground">
        {base && (
          <Row label="무엇이 달랐나요">
            <Pick label="무엇이 달랐나요" value={kind} options={(['early', 'late', 'off', 'overtime'] as AdjustKind[]).map((k) => ({ value: k, text: ADJUST_LABEL[k] }))} onChange={(k) => { setKind(k); setReason(null); }} />
          </Row>
        )}
        <Row label="계획" muted>{base ? fmtClockSegment(base) : '없음'}</Row>
        {base ? (
          <>
            {kind !== 'off' && <Row label={kind === 'overtime' ? '추가 근무 시간' : '줄어든 시간'}><Stepper value={minutes} onChange={setMinutes} /></Row>}
            <Row label="실제">{typeof r === 'string' ? <span className="text-muted-foreground">{fmtClockSegment(base)}</span> : r.off || !r.segment ? '쉬었음' : fmtClockSegment(r.segment)}</Row>
          </>
        ) : (
          <TimeRow start={range[0]} end={range[1]} onChange={(s, e) => setRange([s, e])} />
        )}
        <Row label="사유">
          <Pick label="사유" value={reason} options={(kind === 'overtime' ? OVERTIME_REASONS : REDUCE_REASONS).map((x) => ({ value: x, text: x }))} onChange={setReason} />
        </Row>
        <NoteRow value={note} onChange={setNote} />
      </div>
      <p className="m-0 mt-3 text-caption text-muted-foreground">{base ? '' : '이 날 근무가 없던 사람은 추가근무(대타)로 기록합니다. '}승인 없이 바로 반영되고, 본인에게 알림이 갑니다.</p>
      <div className="mt-3 flex items-center gap-3">
        <button type="button" className="ta-btn-primary" disabled={busy || typeof r === 'string'} onClick={save}>저장</button>
        <button type="button" className="fc-txt text-body" onClick={onCancel}>취소</button>
      </div>
      {error && <p role="alert" className="m-0 mt-2 text-caption ta-tone-bad">{error}</p>}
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
          {/* 한 줄씩(2026-12-29 대표 선택 C안) — 확인할 건은 줄 오른쪽에서 바로 「반려 · 승인」, 그 밖의 사람은 「⋯」로 변동 기록. 「정리 끝」은 아래 고정 버튼 */}
          <section className="ta-panel pt-0">
            {data.closed && <p className="m-0 pt-3 text-caption"><span className="ta-tone-ok">정리 끝 · {fmtAt(data.closed.at)}</span></p>}
            {data.roster.length === 0 && <p className="m-0 py-3 text-body text-muted-foreground">이 날 근무 기록이 없습니다.</p>}
            {data.roster.map((r) => {
              const base = r.off ? null : (r.actual ?? r.plan);
              const pend = r.items.filter((i) => i.status === 'pending');
              const done = r.items.filter((i) => i.status === 'approved');
              return (
                <div key={r.staffId} className="border-t border-border py-3 first:border-t-0">
                  {pend.map((i) => <Pending key={i.id} item={i} base={base} title={<span className="font-medium">{r.name}</span>} onDone={changed} />)}
                  {pend.length === 0 && (
                    <div className="flex items-center gap-3">
                      <span className="min-w-0 flex-1">
                        <span className="block text-body">{r.name}</span>
                        <span className="block text-caption text-muted-foreground tabular">
                          {r.plan ? fmtClockSegment(r.plan) : r.actual ? '계획 없음' : '근무 없음'}
                          {r.off ? ' → 쉬었음' : r.actual ? ` → ${fmtClockSegment(r.actual)}` : r.plan ? ' · 계획대로' : ''}
                          {done.length > 0 && ` · ${done.map(itemText).join(', ')}`}
                        </span>
                      </span>
                      {r.split ? (
                        <span className="shrink-0 text-caption text-muted-foreground">구간이 여럿 — 근무표에서 고치기</span>
                      ) : (
                        <button type="button" aria-label={`${r.name} 변동 기록`} aria-expanded={editing === r.staffId} className="-mr-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-title leading-none text-muted-foreground hover:text-foreground" onClick={() => setEditing(editing === r.staffId ? null : r.staffId)}>⋯</button>
                      )}
                    </div>
                  )}
                  {editing === r.staffId && <RecordForm store={store} date={date} staffId={r.staffId} base={base} onDone={changed} onCancel={() => setEditing(null)} />}
                </div>
              );
            })}
            <div className="border-t border-border py-3">
              <span className="relative inline-flex min-h-[40px] items-center text-body text-muted-foreground hover:text-foreground">
                + 근무가 없던 사람
                <select aria-label="근무가 없던 사람 추가" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" value={adding} onChange={(e) => setAdding(e.target.value)}>
                  <option value="">고르기</option>
                  {data.people.filter((p) => !inRoster.has(p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </span>
              {adding && <p className="m-0 text-body">{data.people.find((p) => p.id === addId)?.name}</p>}
              {adding && <RecordForm key={adding} store={store} date={date} staffId={addId} base={null} onDone={changed} onCancel={() => setAdding('')} />}
            </div>
          </section>
          {!data.closed && (
            <Dock>
              <button type="button" className="ta-fab" disabled={busy || waiting > 0} title={waiting > 0 ? '확인 대기 중인 추가근무를 먼저 처리해 주세요' : undefined} onClick={close}>정리 끝</button>
            </Dock>
          )}

          {data.past.length > 0 && (
            <section className="ta-panel">
              <p className="m-0 mb-2 text-caption text-muted-foreground">확인 대기 중인 다른 날 {data.past.length}건</p>
              {data.past.map((i) => (
                <div key={i.id} className="flex items-center gap-3 border-t border-border py-3 first:border-t-0">
                  <span className="min-w-0 flex-1">
                    <span className="block text-body"><span className="font-medium">{i.name}</span><span className="tabular text-muted-foreground"> · {fmtMd(i.date)}</span></span>
                    <span className="block text-caption text-muted-foreground tabular">
                      추가근무 {fmtDuration(i.minutes)}{i.result ? ` · 실제 ${fmtClockSegment(i.result)}` : ''}{i.reason ? ` · ${i.reason}` : ''} · {lateLabel(daysLate(i.date, kstYmd(i.requestedAt))) || '당일 기록'}
                    </span>
                  </span>
                  <button type="button" className="fc-txt shrink-0 text-body" onClick={() => setDate(i.date)}>열기 ›</button>
                </div>
              ))}
            </section>
          )}
        </>
      )}
    </div>
  );
}
