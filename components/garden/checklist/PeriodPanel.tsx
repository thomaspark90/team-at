'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { dowOf } from '@/lib/teaching/kst';
import { canClear, doneTasks, openTasks, todayShare, type Period, type PeriodData, type PeriodTask } from '@/lib/checklist/period';
import CameraCapture from './CameraCapture';
import ChecklistHero from './ChecklistHero';
import ItemGuide from './ItemGuide';

// 주간 · 월간 목록(2026-12-16) — 제출 없이 체크하면 바로 완료. 주간은 남은 일을 남은 날로 나눠 「오늘 하면 좋은 일」을 먼저 보여 준다.

const md = (ymd: string) => `${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8, 10))}`;
const dayText = (ymd: string) => `${Number(ymd.slice(8, 10))} ${dowOf(ymd)}`;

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
  failed: Record<number, string>;
  canCheck: () => boolean; // 공용 기기에서 이름을 고르지 않았으면 고르기로 안내하고 false
  workerId?: number; // 공용 기기에서 고른 사람
  onTap: (t: PeriodTask) => void;
  onPhoto: (t: PeriodTask, photo: Blob, staffId?: number) => Promise<string | null>;
  actions?: ReactNode;
}) {
  const [camera, setCamera] = useState<{ task: PeriodTask; staffId?: number } | null>(null); // staffId = 카메라를 연 사람 — 찍는 사이 5분이 지나도 그 이름으로
  const [viewPhoto, setViewPhoto] = useState<number | null>(null);
  const list = data[period];
  const done = doneTasks(list.tasks);
  const total = list.tasks.length;
  const until = `${Number(list.end.slice(8, 10))}일(${dowOf(list.end)})`;
  const { share, rest } = period === 'week' ? todayShare(list, data.today) : { share: [], rest: openTasks(list.tasks) };

  const tap = (t: PeriodTask) => {
    if (!canCheck()) return;
    if (!t.check && t.photoRequired) return setCamera({ task: t, staffId: workerId });
    onTap(t);
  };

  const group = (title: string, tasks: PeriodTask[]) =>
    tasks.length > 0 && (
      <section>
        <h3 className="mb-1 border-b border-foreground pb-2 text-body">{title}</h3>
        <ul>
          {tasks.map((t) => {
            const locked = !data.canCheck || (!!t.check && !canClear(t.check, data.today, data.editor));
            return (
              <li key={t.id} className="py-1">
                <div className="flex items-start gap-2">
                  <button type="button" aria-pressed={!!t.check} disabled={locked} onClick={() => tap(t)} className="flex min-h-12 min-w-0 flex-1 touch-manipulation items-start gap-3 py-2 text-left disabled:cursor-default">
                    <span aria-hidden className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-caption ${t.check ? 'bg-tone-ok text-foreground' : 'ring-1 ring-inset ring-muted-foreground/40'}`}>
                      {t.check ? '✓' : ''}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-body ${t.check ? 'text-muted-foreground' : ''}`}>
                        {t.label}
                        {t.photoRequired && !t.check && <span className="ml-2 text-caption ta-tone-warn">사진</span>}
                        {t.late && !t.check && <span className="ml-2 text-caption text-muted-foreground">{period === 'week' ? '지난주에 못 함' : '지난달에 못 함'}</span>}
                      </span>
                      {failed[t.id] && (
                        <span role="alert" className="block w-fit text-caption">
                          <span className="ta-tone-bad">{failed[t.id]}</span>
                        </span>
                      )}
                    </span>
                    {t.check && (
                      <span className="max-w-[7.5rem] shrink-0 text-right text-caption leading-tight text-muted-foreground">
                        <span className="block truncate">{t.check.byName}</span>
                        <span className="tabular block">{dayText(t.check.doneOn)}</span>
                      </span>
                    )}
                  </button>
                  {t.check?.hasPhoto && (data.canCheck || data.editor) && (
                    <button type="button" className="min-h-12 shrink-0 px-2 text-caption text-muted-foreground" aria-expanded={viewPhoto === t.check.id} onClick={() => setViewPhoto(viewPhoto === t.check!.id ? null : t.check!.id)}>
                      사진
                    </button>
                  )}
                </div>
                {t.detail && !t.check && (
                  <div className="pl-9">
                    <ItemGuide text={t.detail} label={t.label} />
                  </div>
                )}
                {t.check?.hasPhoto && viewPhoto === t.check.id && (
                  // eslint-disable-next-line @next/next/no-img-element -- 권한 검사를 거치는 private 사진 스트림
                  <img src={`/api/garden-checklist/period/photo?checkId=${t.check.id}`} alt={`${t.label} 사진`} className="mb-2 mt-1 max-h-96 w-full rounded-md object-contain" />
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
        pct={total ? Math.round((done.length / total) * 100) : 0}
        leftLabel="업무"
        left={done.length}
        total={total}
        deadline={until}
        closed={false}
        actions={actions}
      />
      {!data.canCheck && total > 0 && <p className="text-caption text-muted-foreground">이 지점 직원만 체크할 수 있습니다. 보기만 됩니다.</p>}
      {total === 0 ? (
        <p className="text-body text-muted-foreground">
          {period === 'week' ? '주간' : '월간'} 업무가 없습니다.
        </p>
      ) : (
        <div className="space-y-12 pt-5">
          {group('오늘 하면 좋은 일', share)}
          {group(period === 'week' ? `${dowOf(list.end)}요일까지` : `${Number(list.end.slice(8, 10))}일까지`, rest)}
          {group('한 일', done)}
        </div>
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
