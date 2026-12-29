'use client';

import { Fragment, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import SegmentControl from '@/components/nav/SegmentControl';
import { useInitialStore } from '@/lib/garden/home-store-client';
import { fmtDuration } from '@/lib/schedule/adjust';
import { CHECK_LABEL, type DayChange } from '@/lib/schedule/month-check';
import { isMonth } from '@/lib/schedule/month-confirm';
import { fmtMd, kstToday } from '@/lib/teaching/kst';
import { EMPLOYMENT_LABEL, type Employment } from '@/lib/schedule/types';
import { STORES, type StoreId } from '@/lib/types';
import MonthCheckRequest, { sendRequest, type CheckPerson } from './MonthCheckRequest';

// 월 근무시간 집계 — 사람별 계획/실제 시간·근무일, 시급이 있으면 예상 인건비(실제 시간 × 시급). 급여 확정은 아니고 참고용.
// 추가 · 줄어든 · 변동 · 본인 확인 열(2026-12-29 대표 지시) — 급여 담당이 이 표를 보고 조정한다. 이름을 누르면 날짜별 내역이 열린다.
type Row = CheckPerson & { added: number; reduced: number; count: number; changes: (DayChange & { reasons: string[] })[]; active: boolean; employment: Employment; planHours: number; actualHours: number; planDays: number; actualDays: number; hourlyWage: number | null; estPay: number | null };
const won = (n: number) => n.toLocaleString('ko-KR');
const addMonth = (ym: string, n: number) => {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

export default function MonthlyReport() {
  const { store, setStore, ready } = useInitialStore('yangjae');
  const [month, setMonth] = useState(kstToday().slice(0, 7));
  const [rows, setRows] = useState<Row[] | null>(null);
  const [waiting, setWaiting] = useState(0);
  const [open, setOpen] = useState<number | null>(null); // 날짜별 내역을 펼친 사람
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 알림에서 열면 그 달을 먼저 보여 준다
  useEffect(() => {
    const m = new URLSearchParams(window.location.search).get('month');
    if (isMonth(m)) setMonth(m);
  }, []);
  const load = useCallback(() => {
    if (!ready) return; // 먼저 보여 줄 지점이 정해진 뒤에 부른다
    fetch(`/api/garden-schedule/monthly?store=${store}&month=${month}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => {
        if (j.error) return setError(j.error);
        setError(null);
        setRows(j.rows);
        setWaiting(j.waiting ?? 0);
      })
      .catch(() => setError('불러오지 못했습니다.'));
  }, [store, month, ready]);
  useEffect(() => {
    setRows(null);
    setOpen(null);
    load();
  }, [load]);
  const again = async (id: number) => {
    setBusy(true);
    const err = await sendRequest(month, [id]);
    setBusy(false);
    if (err) return setError(err);
    load();
  };
  const hours = (min: number) => (min ? min / 60 : '');
  const sum = (k: 'planHours' | 'actualHours' | 'added' | 'reduced' | 'count') => (rows ?? []).reduce((n, r) => n + r[k], 0);
  const pay = (rows ?? []).reduce((n, r) => n + (r.estPay ?? 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <SegmentControl ariaLabel="지점" items={STORES.map((s) => ({ id: s.id, label: s.short }))} value={store} onSelect={(id) => setStore(id as StoreId)} />
        <div className="flex items-center gap-3 text-body">
          <button type="button" aria-label="지난달" className="ta-btn" onClick={() => setMonth(addMonth(month, -1))}>‹</button>
          <span className="tabular">{month.replace('-', '년 ')}월</span>
          <button type="button" aria-label="다음달" className="ta-btn" onClick={() => setMonth(addMonth(month, 1))}>›</button>
        </div>
        <Link href="/garden/schedule/staff?g=work" className="ml-auto text-caption text-muted-foreground">시급은 직원 명부에서 ›</Link>
      </div>
      {rows && rows.length > 0 && month <= kstToday().slice(0, 7) && <MonthCheckRequest key={`${store}|${month}`} month={month} people={rows} waiting={waiting} onDone={load} />}
      <section className="ta-panel">
        {error && <p className="m-0 text-body ta-tone-bad">{error}</p>}
        {rows === null && !error && <p className="m-0 text-body text-muted-foreground">불러오는 중…</p>}
        {rows?.length === 0 && <p className="m-0 text-body text-muted-foreground">이 달 기록이 없습니다.</p>}
        {rows && rows.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] border-collapse">
              <thead>
                <tr className="border-b border-foreground text-left text-caption text-muted-foreground">
                  <th className="px-3 py-2 font-normal">이름</th>
                  <th className="px-3 py-2 font-normal">형태</th>
                  <th className="px-3 py-2 text-right font-normal">계획(시간)</th>
                  <th className="px-3 py-2 text-right font-normal">추가(시간)</th>
                  <th className="px-3 py-2 text-right font-normal">줄어든(시간)</th>
                  <th className="px-3 py-2 text-right font-normal">실제(시간)</th>
                  <th className="px-3 py-2 text-right font-normal">근무일</th>
                  <th className="px-3 py-2 text-right font-normal">변동(건)</th>
                  <th className="px-3 py-2 font-normal">본인 확인</th>
                  <th className="px-3 py-2 text-right font-normal">시급(원)</th>
                  <th className="px-3 py-2 text-right font-normal">예상 인건비(원)</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <Fragment key={r.staffId}>
                  <tr className="border-t border-border text-body">
                    <td className="whitespace-nowrap px-3 py-2">
                      {r.count > 0 || r.check.note ? <button type="button" className="fc-txt on text-body" aria-expanded={open === r.staffId} onClick={() => setOpen(open === r.staffId ? null : r.staffId)}>{r.name} <span aria-hidden className="text-muted-foreground">{open === r.staffId ? '▴' : '▾'}</span></button> : r.name}
                      {!r.active && <span className="text-muted-foreground">(퇴사)</span>}
                    </td>
                    <td className="px-3 py-2 text-caption text-muted-foreground">{EMPLOYMENT_LABEL[r.employment]}</td>
                    <td className="px-3 py-2 text-right tabular">{r.planHours || ''}</td>
                    <td className="px-3 py-2 text-right font-medium tabular">{hours(r.added)}</td>
                    <td className="px-3 py-2 text-right font-medium tabular">{hours(r.reduced)}</td>
                    <td className="px-3 py-2 text-right tabular">{r.actualHours || ''}</td>
                    <td className="px-3 py-2 text-right tabular">{r.actualDays || ''}</td>
                    <td className="px-3 py-2 text-right tabular">{r.count || ''}</td>
                    <td className="whitespace-nowrap px-3 py-2">
                      {!r.hasAccount ? <span className="text-muted-foreground">계정 없음</span> : <span className={r.check.status === 'ok' ? 'ta-tone-ok' : r.check.status === 'differs' || r.check.status === 'changed' ? 'ta-tone-warn' : 'text-muted-foreground'}>{CHECK_LABEL[r.check.status]}</span>}
                    </td>
                    <td className="px-3 py-2 text-right tabular text-muted-foreground">{r.hourlyWage != null ? won(r.hourlyWage) : ''}</td>
                    <td className="px-3 py-2 text-right tabular">{r.estPay != null ? won(r.estPay) : ''}</td>
                  </tr>
                  {open === r.staffId && (
                    <tr>
                      <td colSpan={11} className="px-3 pb-4 text-body">
                        {r.changes.map((c) => (
                          <p key={c.date} className="m-0 py-1">
                            <span className="tabular">{fmtMd(c.date)} · {c.delta === 0 ? '시각만 바뀜' : `${c.delta > 0 ? '+' : '−'}${fmtDuration(Math.abs(c.delta))}`}</span>
                            <span className="ml-3 text-caption text-muted-foreground">{c.from} → {c.to}{c.reasons.length > 0 && ` · ${c.reasons.join(' · ')}`}</span>
                          </p>
                        ))}
                        {r.check.note && <p className="m-0 mt-2">본인이 남긴 말 — {r.check.note}</p>}
                        {(r.check.status === 'differs' || r.check.status === 'changed') && (
                          <div className="mt-3 flex flex-wrap items-center gap-3">
                            <button type="button" className="ta-btn" disabled={busy} onClick={() => again(r.staffId)}>다시 확인 요청</button>
                            <span className="text-caption text-muted-foreground">고칠 것은 「근무 정리」에서 그 날짜로 넘겨 기록한 뒤 다시 보내세요.</span>
                          </div>
                        )}
                      </td>
                    </tr>
                  )}
                  </Fragment>
                ))}
                <tr className="border-t border-border text-body font-medium">
                  <td className="px-3 py-2">합계</td>
                  <td />
                  <td className="px-3 py-2 text-right tabular">{sum('planHours')}</td>
                  <td className="px-3 py-2 text-right tabular">{hours(sum('added'))}</td>
                  <td className="px-3 py-2 text-right tabular">{hours(sum('reduced'))}</td>
                  <td className="px-3 py-2 text-right tabular">{sum('actualHours')}</td>
                  <td />
                  <td className="px-3 py-2 text-right tabular">{sum('count') || ''}</td>
                  <td />
                  <td />
                  <td className="px-3 py-2 text-right tabular">{pay ? won(pay) : ''}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
        <p className="m-0 mt-4 text-caption text-muted-foreground">실제 = 실제 기록이 있으면 그것, 없으면 배포된 계획. 추가 · 줄어든 = 실제 기록이 계획과 다른 날의 차이(이 지점). 본인 확인은 두 지점을 합쳐 받습니다. 휴게시간은 빼지 않았습니다. 예상 인건비 = 실제 시간 × 시급(주휴·수당 미반영, 참고용).</p>
      </section>
    </div>
  );
}
