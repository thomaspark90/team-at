'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { dowOf } from '@/lib/teaching/kst';
import { datesOf, isLate, PERIOD_LABEL, WEEK_ORDER, type Period, type PeriodData, type PeriodTask } from '@/lib/checklist/period';
import { weekdayOf } from '@/lib/checklist/logic';
import CameraCapture from './CameraCapture';
import ChecklistHero from './ChecklistHero';
import ItemGuide from './ItemGuide';
import { WEEKDAYS } from './weekdays';

// 주간 · 월간 화면(2026-12-16 시안 B) — 처음에는 이번 주 · 이번 달에 남은 업무를 모두(못 한 것부터 날짜순) 보여 주고, 달력에서 날짜를 누르면 그날 것만 보인다.
// 점: 민트 = 함, 노랑 = 지난 날에 못 함, 빈 원 = 아직. 제출 없이 체크하면 바로 완료되고, 조와 상관없이 누구나 · 미리 해도 된다.

const md = (ymd: string) => `${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8, 10))}`;
const dayNo = (ymd: string) => Number(ymd.slice(8, 10));

export default function PeriodPanel({
  data,
  period,
  storeLabel,
  failed,
  canCheck,
  workerId,
  onTap,
  onPhoto,
  actions,
}: {
  data: PeriodData;
  period: Period;
  storeLabel: string | null;
  failed: Record<string, string>;
  canCheck: () => boolean; // 공용 기기에서 이름을 고르지 않았으면 고르기로 안내하고 false
  workerId?: number; // 공용 기기에서 고른 사람
  onTap: (t: PeriodTask) => void;
  onPhoto: (t: PeriodTask, photo: Blob, staffId?: number) => Promise<string | null>;
  actions?: ReactNode;
}) {
  const [camera, setCamera] = useState<{ task: PeriodTask; staffId?: number } | null>(null); // staffId = 카메라를 연 사람 — 찍는 사이 5분이 지나도 그 이름으로
  const [viewPhoto, setViewPhoto] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null); // 달력에서 누른 날. null = 전체
  const { today } = data;
  const list = data[period];
  const day = picked && picked >= list.start && picked <= list.end ? picked : null;
  const dates = datesOf(list);
  const on = (d: string) => list.tasks.filter((t) => t.due === d);
  const left = list.tasks.filter((t) => !t.check); // 날짜순이라 못 한 것이 맨 위
  const did = list.tasks.filter((t) => t.check).sort((a, b) => b.check!.doneAt.localeCompare(a.check!.doneAt));
  const total = list.tasks.length;
  const done = did.length;
  const dayName = (d: string) => (period === 'week' ? `${dowOf(d)}요일` : `${dayNo(d)}일 ${dowOf(d)}요일`);
  const dayTitle = (d: string) => (d === today ? `오늘 · ${dayName(d)}` : dayName(d));

  const tap = (t: PeriodTask) => {
    if (!canCheck()) return;
    if (!t.check && t.photoRequired) return setCamera({ task: t, staffId: workerId });
    onTap(t);
  };

  const group = (title: string, tasks: PeriodTask[]) => (
    <section>
      <div className="mb-1 flex items-end justify-between border-b border-foreground pb-2">
        <h3 className="text-body">{title}</h3>
        {day && (
          <button type="button" className="-my-2 min-h-10 text-caption text-muted-foreground hover:text-foreground" onClick={() => setPicked(null)}>
            전체 보기
          </button>
        )}
      </div>
      <ul>
        {tasks.map((t) => {
          const { check } = t;
          return (
            <li key={t.key} className="py-1">
              <div className="flex items-start gap-2">
                <button type="button" aria-pressed={!!check} disabled={!data.canCheck || (!!check && !check.clearable)} onClick={() => tap(t)} className="flex min-h-12 min-w-0 flex-1 touch-manipulation items-start gap-3 py-2 text-left disabled:cursor-default">
                  <span aria-hidden className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-caption ${check ? 'bg-tone-ok text-foreground' : 'ring-1 ring-inset ring-muted-foreground/40'}`}>
                    {check ? '✓' : ''}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block text-body ${check ? 'text-muted-foreground' : ''}`}>
                      {t.label}
                      {t.photoRequired && !check && <span className="ml-2 text-caption ta-tone-warn">사진</span>}
                    </span>
                    {isLate(t, today) && <span className="block w-fit text-caption ta-tone-warn">{period === 'week' ? `${dowOf(t.due)}요일` : `${dayNo(t.due)}일`}에 못 함</span>}
                    {!day && !check && t.due >= today && <span className="block text-caption text-muted-foreground">{dayTitle(t.due)}</span>}
                    {failed[t.key] && (
                      <span role="alert" className="block w-fit text-caption ta-tone-bad">
                        {failed[t.key]}
                      </span>
                    )}
                  </span>
                  <span className="max-w-[7.5rem] shrink-0 text-right text-caption leading-tight text-muted-foreground">
                    <span className="block truncate">{check ? check.byName : t.shiftName}</span>
                    <span className="tabular block">{check ? `${dayNo(check.doneOn)} ${dowOf(check.doneOn)}` : t.dueTime}</span>
                  </span>
                </button>
                {check?.hasPhoto && (data.canCheck || data.editor) && (
                  <button type="button" className="min-h-12 shrink-0 px-2 text-caption text-muted-foreground" aria-expanded={viewPhoto === t.key} onClick={() => setViewPhoto(viewPhoto === t.key ? null : t.key)}>
                    사진
                  </button>
                )}
              </div>
              {t.detail && !check && (
                <div className="pl-9">
                  <ItemGuide text={t.detail} label={t.label} />
                </div>
              )}
              {check?.hasPhoto && viewPhoto === t.key && (
                // eslint-disable-next-line @next/next/no-img-element -- 권한 검사를 거치는 private 사진 스트림
                <img src={`/api/garden-checklist/period/photo?checkId=${check.id}&source=${check.source}`} alt={`${t.label} 사진`} className="mb-2 mt-1 max-h-96 w-full rounded-md object-contain" />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );

  return (
    <div className="space-y-5">
      <ChecklistHero
        title={period === 'week' ? `이번 주 · ${md(list.start)} – ${md(list.end)}` : `이번 달 · ${Number(list.start.slice(5, 7))}월`}
        storeLabel={storeLabel}
        pct={total ? Math.round((done / total) * 100) : 0}
        leftLabel="업무"
        left={done}
        total={total}
        deadline={`${dayNo(list.end)}일(${dowOf(list.end)})`}
        closed={false}
        actions={actions}
      />
      {!data.canCheck && total > 0 && <p className="text-caption text-muted-foreground">이 지점 직원만 체크할 수 있습니다. 보기만 됩니다.</p>}
      {total === 0 ? (
        <p className="text-body text-muted-foreground">이번 {period === 'week' ? '주에 할 주간' : '달에 할 월간'} 업무가 없습니다.</p>
      ) : (
        <>
          <div role="group" aria-label="날짜" className="grid grid-cols-7 gap-y-1 pt-2 text-center">
            {WEEK_ORDER.map((d) => (
              <span key={d} className="text-caption text-muted-foreground">
                {WEEKDAYS[d]}
              </span>
            ))}
            {Array.from({ length: WEEK_ORDER.indexOf(weekdayOf(list.start)) }, (_, i) => (
              <span key={`blank-${i}`} />
            ))}
            {dates.map((d) => {
              const tasks = on(d);
              const look = d === day ? 'bg-foreground text-background' : d === today ? 'ring-1 ring-inset ring-foreground' : tasks.length ? '' : 'text-muted-foreground/60';
              return (
                <button key={d} type="button" aria-label={`${md(d)} ${dowOf(d)}요일 업무 ${tasks.length}개`} aria-pressed={d === day} onClick={() => setPicked(d === day ? null : d)} className="flex min-h-14 flex-col items-center">
                  <span className={`tabular flex h-9 w-9 items-center justify-center rounded-full text-body ${look}`}>{dayNo(d)}</span>
                  <span aria-hidden className="mt-1 flex min-h-2 max-w-9 flex-wrap justify-center gap-1">
                    {tasks.map((t) => (
                      <span key={t.key} className={`h-2 w-2 rounded-full ${t.check ? 'bg-tone-ok' : isLate(t, today) ? 'bg-tone-warn' : 'ring-1 ring-inset ring-muted-foreground/60'}`} />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="space-y-12 pt-3">
            {day ? (
              <>
                {group(dayTitle(day), on(day))}
                {on(day).length === 0 && <p className="!mt-3 text-body text-muted-foreground">이날 하기로 한 {PERIOD_LABEL[period]} 업무가 없습니다.</p>}
              </>
            ) : (
              <>
                {left.length > 0 ? group(`남은 ${PERIOD_LABEL[period]} 업무`, left) : <p className="text-body text-muted-foreground">{PERIOD_LABEL[period]} 업무를 모두 했습니다.</p>}
                {did.length > 0 && group('한 일', did)}
              </>
            )}
          </div>
        </>
      )}
      {/* 업무 추가 — 관리 담당 · 운영진에게만. 설정 화면의 입력 시트로 간다 */}
      {data.canManage && (
        <Link href={`/garden/checklist/items?period=${period}&add=1`} className="ta-btn !mt-10 h-12 w-full">
          업무 추가
        </Link>
      )}
      {camera && (
        <CameraCapture
          title={camera.task.label}
          onClose={() => setCamera(null)}
          onUse={async (photo) => {
            const bad = await onPhoto(camera.task, photo, camera.staffId);
            if (!bad) setCamera(null);
            return bad;
          }}
        />
      )}
    </div>
  );
}
