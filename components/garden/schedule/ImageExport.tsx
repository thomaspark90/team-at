'use client';

import { useEffect, useMemo, useState } from 'react';
import SegmentControl from '@/components/nav/SegmentControl';
import { usePending } from '@/components/garden/people/usePending';
import { monthImages, weekImage, type ImageLayout, type ScheduleImage } from '@/lib/schedule/export-image';
import { monthWeeks } from '@/lib/schedule/month';
import { weekStartOf } from '@/lib/schedule/time';
import type { WeekData } from '@/lib/schedule/types';
import { addDays, fmtMd } from '@/lib/teaching/kst';
import type { StoreId } from '@/lib/types';
import { paintScheduleImage } from './paintScheduleImage';
import SheetDiffNotice, { type SheetCheck } from './SheetDiffNotice';

// 근무표 이미지 저장(2026-12-29 대표 지시) — 앱을 쓰지 않는 직원에게 단톡방으로 돌릴 그림. 「일 / 주 / 월」 줄 오른쪽의 버튼 하나와 창 하나. 버튼 · 창 이름은 「공유하기」(같은 날 대표 지시 — 「이미지」에서 바꿈).
// 운영진 · 대표에게만 보인다. 보던 주 또는 달이 먼저 골라져 있고, 배포하지 않은 계획도 받을 수 있다(그림에 「배포 전 초안」이 찍힌다).
// 「내 스케줄」(MyScheduleFab, 같은 날 대표 지시) — 창을 띄우지 않고 근무표 화면에서 바로 내 줄만 강조한다. 켜 둔 채 「공유하기」를 열면 그림도 내 줄만 강조된다(focus).
// 그림의 모양은 lib/schedule/export-image, 칠하기는 paintScheduleImage. 브라우저 안에서만 만든다.
// 그림의 모양(Layout)은 둘 중에 고른다(2026-12-30 대표 지시): Name = 요일 아래 이름(기본) · Symbol = 이름이 왼쪽에 한 줄씩, 칸에 O · M · C. 고른 모양은 이 기기에 기억해 다음에도 그대로 열린다.
// 고르는 자리는 미리보기 아래 정보 줄의 오른쪽 끝, 글자만(같은 날 대표 선택 · 시안 3안).
// 창이 열리면 시트와 앱이 같은지 먼저 확인한다(SheetDiffNotice, 같은 날 대표 지시) — 확인하는 몇 초 동안은 저장 · 공유 · 복사를 잠그고, 시트 수정이 반영 전이면 경고와 「시트 반영하기」를 띄운다.
type Range = 'week' | 'month';
const LAYOUT_KEY = 'ta.schedule.shareLayout';
const savedLayout = (): ImageLayout => {
  try {
    return localStorage.getItem(LAYOUT_KEY) === 'grid' ? 'grid' : 'list';
  } catch {
    return 'list';
  }
};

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

export default function ImageExport({ store, date, initial, focus = null }: { store: StoreId; date: string; initial: Range; focus?: number | null }) {
  const editor = !!usePending()?.editor;
  const [open, setOpen] = useState(false);
  if (!editor) return null;
  return (
    <>
      {/* 아이콘만 · 테두리 없이 · 줄 오른쪽 끝(2026-12-29 대표 선택 A안) — 누르는 면은 40×40 */}
      <button type="button" aria-label="공유하기" title="공유하기" className="-mr-2.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-foreground hover:bg-accent" onClick={() => setOpen(true)}>
        <svg aria-hidden viewBox="0 0 16 16" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.2">
          <path d="M8 10V2m0 0L5 5m3-3 3 3M2.5 11v2.5h11V11" />
        </svg>
      </button>
      {open && <ImageDialog store={store} date={date} initial={initial} focus={focus} onClose={() => setOpen(false)} />}
    </>
  );
}

/** 「내 스케줄」 — 화면 오른쪽 아래에 떠 있는 켜고 끄는 버튼. 켜면 근무표 화면에서 내 줄만 남고 나머지는 흐려진다(흐리게 하는 일은 페이지가 한다). */
export function MyScheduleFab({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button type="button" aria-pressed={on} className={on ? 'ta-fab-sub' : 'ta-fab'} onClick={onToggle}>
      {on ? '전체 보기' : '내 스케줄'}
    </button>
  );
}

function ImageDialog({ store, date, initial, focus = null, onClose }: { store: StoreId; date: string; initial: Range; focus?: number | null; onClose: () => void }) {
  const [range, setRange] = useState<Range>(initial);
  const [layout, setLayout] = useState<ImageLayout>(savedLayout);
  const pickLayout = (v: ImageLayout) => {
    setLayout(v);
    try {
      localStorage.setItem(LAYOUT_KEY, v);
    } catch {
      // 저장이 막힌 브라우저 — 이번에만 바꾼다
    }
  };
  // 월 전체는 주마다 한 장씩 — 한 장으로 이으면 카카오톡이 긴 변 기준으로 줄여 글자가 뭉개진다(2026-12-29)
  const [made, setMade] = useState<{ image: ScheduleImage; blob: Blob; url: string }[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetCheck>('checking');
  const [redraw, setRedraw] = useState(0); // 시트를 반영한 뒤 그림을 다시 그린다
  const week = weekStartOf(date);
  const month = date.slice(0, 7);
  const starts = range === 'week' ? [week] : monthWeeks(month);
  const [from, to] = [starts[0], addDays(starts[starts.length - 1], 6)];
  const ready = !!made && sheet !== 'checking';

  useEffect(() => {
    let on = true; // 범위를 빨리 바꾸면 늦게 온 앞 그림은 버린다
    let urls: string[] = [];
    setMade(null);
    setError(null);
    setNotice(null);
    (async () => {
      const weeks = await loadWeeks(store, range === 'week' ? [week] : monthWeeks(month));
      const images = (range === 'week' ? [weekImage(weeks[0], store, stampNow(), focus, layout)] : monthImages(weeks, store, month, stampNow(), focus, layout)).filter((i) => !i.empty);
      if (images.length === 0) throw new Error(range === 'week' ? '이 주에는 넣어 둔 근무 계획이 없습니다.' : '이 달에는 넣어 둔 근무 계획이 없습니다.');
      const blobs = await Promise.all(images.map(paintScheduleImage));
      if (!on) return;
      urls = blobs.map((b) => URL.createObjectURL(b));
      setMade(images.map((image, i) => ({ image, blob: blobs[i], url: urls[i] })));
    })().catch((e: Error) => on && setError(e.message || '이미지를 만들지 못했습니다.'));
    return () => {
      on = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [store, range, week, month, focus, layout, redraw]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const files = useMemo(() => (made ? made.map((m) => new File([m.blob], m.image.fileName, { type: 'image/png' })) : null), [made]);
  const many = (made?.length ?? 0) > 1;
  // 폰은 공유 창(카카오톡으로 바로), 공유 창이 없는 PC 브라우저는 클립보드 복사가 주 행동
  const canShare = !!files && typeof navigator !== 'undefined' && !!navigator.canShare?.({ files });
  const canCopy = typeof navigator !== 'undefined' && !!navigator.clipboard?.write && typeof ClipboardItem !== 'undefined';

  const save = () => {
    if (!made) return;
    made.forEach((m, i) =>
      setTimeout(() => {
        const a = document.createElement('a');
        a.href = m.url;
        a.download = m.image.fileName;
        a.click();
      }, i * 250), // 여러 장을 한꺼번에 누르면 브라우저가 뒤의 것을 막는다
    );
    setNotice(many ? `${made.length}장을 저장했습니다.` : '저장했습니다.');
  };
  const share = async () => {
    if (!files || !made) return;
    try {
      await navigator.share({ files, title: made[0].image.title });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError('공유하지 못했습니다. 「사진으로 저장」을 써 주세요.');
    }
  };
  const copy = async () => {
    if (!made) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': made[0].blob })]);
      setNotice('복사했습니다. 카카오톡 대화창에 붙여넣으세요.');
    } catch {
      setError('복사하지 못했습니다. 「사진으로 저장」을 써 주세요.');
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-foreground/20 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="공유하기" className="ta-card flex max-h-[90vh] w-full max-w-[460px] flex-col" onClick={(e) => e.stopPropagation()}>
        <h2 className="m-0 text-title">공유하기</h2>
        <div className="mt-4 short:mt-2">
          <SegmentControl
            ariaLabel="범위"
            items={[{ id: 'week', label: `이 주 ${fmtMd(week).replace(/\(.\)/, '')}–${fmtMd(addDays(week, 6)).replace(/\(.\)/, '')}` }, { id: 'month', label: `${Number(month.slice(5))}월 전체` }]}
            value={range}
            onSelect={(id) => setRange(id as Range)}
          />
        </div>
        <SheetDiffNotice store={store} from={from} to={to} onState={setSheet} onSynced={() => setRedraw((n) => n + 1)} />
        <div className="mt-3 min-h-[160px] flex-1 overflow-y-auto rounded-md bg-muted/50 p-3">
          {made?.map((m) => <img key={m.url} src={m.url} alt={m.image.title} className="mb-3 block w-full last:mb-0" />)}
          {!made && !error && <p className="m-0 text-body text-muted-foreground">그리는 중…</p>}
          {error && <p className="m-0 text-body ta-tone-bad">{error}</p>}
        </div>
        <p className="m-0 mt-2 flex min-h-6 flex-wrap items-center gap-x-3 text-caption text-muted-foreground">
          {made && <span className="tabular">{many ? `사진 ${made.length}장(주마다 한 장) · ` : ''}가로 {made[0].image.width * 2}px</span>}
          {made?.some((m) => m.image.draft) && <span className="ta-tone-warn">배포 전 계획 포함 · 그림에 「배포 전 초안」 표시</span>}
          {made && focus != null && !made.some((m) => m.image.focused) && <span>이 기간 이 지점에는 내 근무가 없어 전체를 보여 줍니다</span>}
          {made && sheet === 'checking' && <span>시트와 같은지 확인하는 중…</span>}
          {notice && <span className="text-foreground">{notice}</span>}
          <span role="radiogroup" aria-label="Layout" className="ml-auto flex items-center gap-3">
            <span>Layout</span>
            {(['grid', 'list'] as const).map((id) => (
              <button key={id} type="button" role="radio" aria-checked={layout === id} className={`min-h-9 underline-offset-4 ${layout === id ? 'text-foreground underline' : 'hover:text-foreground'}`} onClick={() => pickLayout(id)}>
                {id === 'grid' ? 'Symbol' : 'Name'}
              </button>
            ))}
          </span>
        </p>
        <div className="mt-4 flex flex-wrap justify-end gap-2 short:mt-2">
          <button type="button" className="ta-btn mr-auto" onClick={onClose}>닫기</button>
          <button type="button" className="ta-btn" disabled={!ready} onClick={save}>사진으로 저장</button>
          {canShare ? (
            <button type="button" className="ta-btn-primary" disabled={!ready} onClick={share}>공유</button>
          ) : (
            canCopy && !many && <button type="button" className="ta-btn-primary" disabled={!ready} onClick={copy}>복사</button>
          )}
        </div>
      </div>
    </div>
  );
}
