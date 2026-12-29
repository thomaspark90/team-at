'use client';

import { useEffect, useMemo, useState } from 'react';
import SegmentControl from '@/components/nav/SegmentControl';
import { usePending } from '@/components/garden/people/usePending';
import { monthImage, weekImage, type ScheduleImage } from '@/lib/schedule/export-image';
import { monthWeeks } from '@/lib/schedule/month';
import { weekStartOf } from '@/lib/schedule/time';
import type { WeekData } from '@/lib/schedule/types';
import { addDays, fmtMd } from '@/lib/teaching/kst';
import type { StoreId } from '@/lib/types';
import { paintScheduleImage } from './paintScheduleImage';

// 근무표 이미지 저장(2026-12-29 대표 지시) — 앱을 쓰지 않는 직원에게 단톡방으로 돌릴 그림. 「일 / 주 / 월」 줄 오른쪽의 버튼 하나와 창 하나.
// 운영진 · 대표에게만 보인다. 보던 주 또는 달이 먼저 골라져 있고, 배포하지 않은 계획도 받을 수 있다(그림에 「배포 전 초안」이 찍힌다).
// 「내 스케줄」(MyScheduleFab, 같은 날 대표 지시) — 명부에 이어진 계정이면 누구에게나 화면 아래에 떠 있다. 누르면 같은 창이 열리되 내 줄만 색이 남고 나머지는 흐려진 그림이 나온다.
// 직원에게는 배포된 계획만 온다(API 가 강제).
// 그림의 모양은 lib/schedule/export-image, 칠하기는 paintScheduleImage. 브라우저 안에서만 만든다.
type Range = 'week' | 'month';

const stampNow = () => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return `${p.month}/${p.day} ${p.hour}:${p.minute} 기준`;
};

async function loadWeeks(store: StoreId, starts: string[]): Promise<WeekData[]> {
  return Promise.all(
    starts.map(async (w) => {
      const r = await fetch(`/api/garden-schedule?store=${store}&week=${w}`, { cache: 'no-store' });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.error) throw new Error(j.error ?? '불러오지 못했습니다.');
      return j as WeekData;
    }),
  );
}

export default function ImageExport({ store, date, initial }: { store: StoreId; date: string; initial: Range }) {
  const editor = !!usePending()?.editor;
  const [open, setOpen] = useState(false);
  if (!editor) return null;
  return (
    <>
      <button type="button" className="ta-btn" onClick={() => setOpen(true)}>
        <svg aria-hidden viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.2">
          <path d="M8 2v8m0 0L5 7m3 3 3-3M2.5 11v2.5h11V11" />
        </svg>
        이미지
      </button>
      {open && <ImageDialog store={store} date={date} initial={initial} onClose={() => setOpen(false)} />}
    </>
  );
}

export function MyScheduleFab({ store, date, initial }: { store: StoreId; date: string; initial: Range }) {
  const me = usePending()?.me ?? null;
  const [open, setOpen] = useState(false);
  if (me == null) return null;
  return (
    <>
      <button type="button" className="ta-fab ta-fab-side" onClick={() => setOpen(true)}>내 스케줄</button>
      {open && <ImageDialog store={store} date={date} initial={initial} focus={me} onClose={() => setOpen(false)} />}
    </>
  );
}

function ImageDialog({ store, date, initial, focus = null, onClose }: { store: StoreId; date: string; initial: Range; focus?: number | null; onClose: () => void }) {
  const [range, setRange] = useState<Range>(initial);
  const [made, setMade] = useState<{ image: ScheduleImage; blob: Blob; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const week = weekStartOf(date);
  const month = date.slice(0, 7);

  useEffect(() => {
    let on = true; // 범위를 빨리 바꾸면 늦게 온 앞 그림은 버린다
    let url: string | null = null;
    setMade(null);
    setError(null);
    setNotice(null);
    (async () => {
      const weeks = await loadWeeks(store, range === 'week' ? [week] : monthWeeks(month));
      const image = range === 'week' ? weekImage(weeks[0], store, stampNow(), focus) : monthImage(weeks, store, month, stampNow(), focus);
      if (image.empty) throw new Error(range === 'week' ? '이 주에는 넣어 둔 근무 계획이 없습니다.' : '이 달에는 넣어 둔 근무 계획이 없습니다.');
      const blob = await paintScheduleImage(image);
      if (!on) return;
      url = URL.createObjectURL(blob);
      setMade({ image, blob, url });
    })().catch((e: Error) => on && setError(e.message || '이미지를 만들지 못했습니다.'));
    return () => {
      on = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [store, range, week, month, focus]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const file = useMemo(() => (made ? new File([made.blob], made.image.fileName, { type: 'image/png' }) : null), [made]);
  // 폰은 공유 창(카카오톡으로 바로), 공유 창이 없는 PC 브라우저는 클립보드 복사가 주 행동
  const canShare = !!file && typeof navigator !== 'undefined' && !!navigator.canShare?.({ files: [file] });
  const canCopy = typeof navigator !== 'undefined' && !!navigator.clipboard?.write && typeof ClipboardItem !== 'undefined';

  const save = () => {
    if (!made) return;
    const a = document.createElement('a');
    a.href = made.url;
    a.download = made.image.fileName;
    a.click();
    setNotice('저장했습니다.');
  };
  const share = async () => {
    if (!file || !made) return;
    try {
      await navigator.share({ files: [file], title: made.image.title });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError('공유하지 못했습니다. 「사진으로 저장」을 써 주세요.');
    }
  };
  const copy = async () => {
    if (!made) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': made.blob })]);
      setNotice('복사했습니다. 카카오톡 대화창에 붙여넣으세요.');
    } catch {
      setError('복사하지 못했습니다. 「사진으로 저장」을 써 주세요.');
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-foreground/20 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={focus == null ? '이미지로 저장' : '내 스케줄'} className="ta-card flex max-h-[90vh] w-full max-w-[460px] flex-col" onClick={(e) => e.stopPropagation()}>
        <h2 className="m-0 text-title">{focus == null ? '이미지로 저장' : '내 스케줄'}</h2>
        <div className="mt-4 short:mt-2">
          <SegmentControl
            ariaLabel="범위"
            items={[{ id: 'week', label: `이 주 ${fmtMd(week).replace(/\(.\)/, '')}–${fmtMd(addDays(week, 6)).replace(/\(.\)/, '')}` }, { id: 'month', label: `${Number(month.slice(5))}월 전체` }]}
            value={range}
            onSelect={(id) => setRange(id as Range)}
          />
        </div>
        <div className="mt-3 min-h-[160px] flex-1 overflow-y-auto rounded-md bg-muted/50 p-3">
          {made && <img src={made.url} alt={made.image.title} className="block w-full" />}
          {!made && !error && <p className="m-0 text-body text-muted-foreground">그리는 중…</p>}
          {error && <p className="m-0 text-body ta-tone-bad">{error}</p>}
        </div>
        <p className="m-0 mt-2 flex min-h-6 flex-wrap items-center gap-x-3 text-caption text-muted-foreground">
          {made && <span className="tabular">{made.image.width} × {made.image.height}px</span>}
          {made?.image.draft && <span className="ta-tone-warn">배포 전 계획 포함 · 그림에 「배포 전 초안」 표시</span>}
          {made && focus != null && !made.image.focused && <span>이 기간 이 지점에는 내 근무가 없어 전체를 보여 줍니다</span>}
          {notice && <span className="text-foreground">{notice}</span>}
        </p>
        <div className="mt-4 flex flex-wrap justify-end gap-2 short:mt-2">
          <button type="button" className="ta-btn mr-auto" onClick={onClose}>닫기</button>
          <button type="button" className="ta-btn" disabled={!made} onClick={save}>사진으로 저장</button>
          {canShare ? (
            <button type="button" className="ta-btn-primary" onClick={share}>공유</button>
          ) : (
            canCopy && <button type="button" className="ta-btn-primary" disabled={!made} onClick={copy}>복사</button>
          )}
        </div>
      </div>
    </div>
  );
}
