'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import PageShell from '@/components/PageShell';
import GardenNav from '@/components/garden/GardenNav';
import HourlyStrip from '@/components/garden/schedule/HourlyStrip';
import { postMonthConfirm, useMonthConfirm } from '@/components/garden/schedule/MonthConfirmTasks';
import Dock from '@/components/ui/Dock';
import { isMonth, monthLabel, weeksOfMonth } from '@/lib/schedule/month-confirm';
import type { WeekData } from '@/lib/schedule/types';
import { addDays } from '@/lib/teaching/kst';
import { STORES, type StoreId } from '@/lib/types';

// 스케줄 초안 검토(2026-12-29 대표 지시) — 한 달의 주를 시간 막대로 이어 보고, 운영진 · 대표가 맨 아래에서 확정한다.
// 여기서는 고치지 않는다. 고칠 것은 근무표에서 고친 뒤 다시 연다.
const md = (ymd: string) => `${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8))}`;

function Review() {
  const q = useSearchParams();
  const router = useRouter();
  const store = STORES.find((s) => s.id === q.get('store'))?.id as StoreId | undefined;
  const month = q.get('month');
  const ok = !!store && isMonth(month);
  const [weeks, setWeeks] = useState<WeekData[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const { data } = useMonthConfirm(ok);
  useEffect(() => {
    if (!ok) return;
    Promise.all(
      weeksOfMonth(month!).map(async (w) => {
        const r = await fetch(`/api/garden-schedule?store=${store}&week=${w}`, { cache: 'no-store' });
        if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? '불러오지 못했습니다.');
        return (await r.json()) as WeekData;
      }),
    )
      .then(setWeeks)
      .catch((e: Error) => setError(e.message));
  }, [ok, store, month]);

  if (!ok) return <p className="text-body text-muted-foreground">지점과 달이 올바르지 않습니다.</p>;
  const item = data?.items.find((i) => i.store === store && i.month === month);
  const pending = new Set(item?.weeks ?? []);
  const confirm = async () => {
    setBusy(true);
    const err = await postMonthConfirm(store!, month!, 'confirm');
    setBusy(false);
    if (err) return setError(err);
    router.push('/garden');
  };
  return (
    <div className="space-y-14">
      {error && <p role="alert" className="m-0 text-body ta-tone-bad">{error}</p>}
      {!weeks && !error && <p className="text-body text-muted-foreground">불러오는 중…</p>}
      {weeks?.map((w) => (
        <section key={w.weekStart} className="ta-panel">
          <p className="m-0 mb-4 text-body text-muted-foreground">
            {md(w.weekStart)} ~ {md(addDays(w.weekStart, 6))} ·{' '}
            <span className={w.published ? 'ta-tone-ok' : 'ta-tone-warn'}>{w.published ? '배포됨' : pending.has(w.weekStart) ? '확정하면 직원에게 보임' : '작성 중'}</span>
          </p>
          <HourlyStrip days={w.days} shifts={w.shifts.filter((s) => s.store === store && s.kind === 'plan')} staff={w.staff} roles={w.roles} store={store!} leadWarn={w.editor} />
        </section>
      ))}
      {weeks && data?.editor && item && item.shiftCount > 0 && (
        <Dock>
          {asking ? (
            <>
              <button type="button" className="ta-fab" disabled={busy} onClick={confirm}>
                직원에게 보이게 확정
              </button>
              <button type="button" className="ta-fab-sub" onClick={() => setAsking(false)}>
                취소
              </button>
            </>
          ) : (
            <button type="button" className="ta-fab" onClick={() => setAsking(true)}>
              {monthLabel(month!)} 스케줄 확정하기
            </button>
          )}
        </Dock>
      )}
    </div>
  );
}

export default function ScheduleReviewPage() {
  return (
    <PageShell nav={<GardenNav />} title={<TitleFromQuery />} close={{ href: '/garden', label: '홈으로', plain: true }} actions={<Link href="/garden/schedule" className="fc-txt text-body">근무표에서 고치기</Link>}>
      <Suspense fallback={null}>
        <Review />
      </Suspense>
    </PageShell>
  );
}

function TitleInner() {
  const q = useSearchParams();
  const store = STORES.find((s) => s.id === q.get('store'));
  const month = q.get('month');
  return <>{isMonth(month) ? `${monthLabel(month)} ` : ''}{store?.label ?? ''} 스케줄 검토</>;
}
function TitleFromQuery() {
  return (
    <Suspense fallback="스케줄 검토">
      <TitleInner />
    </Suspense>
  );
}
