'use client';

import { useEffect, useState } from 'react';
import { CloseButton } from '@/components/nav/CloseLink';
import RepeatPicker, { type Repeat } from './RepeatPicker';
import TimeSelect from './TimeSelect';

// 고른 업무 한 번에 바꾸기(2026-12-15) — 손댄 것만 바뀐다. 시간 · 반복 · 사진 필수는 [저장], 보관은 한 번 더 묻는다(2026-12-16).
export default function BulkSheet({ count, onSave, onClose }: { count: number; onSave: (patch: Record<string, unknown>) => Promise<boolean>; onClose: () => void }) {
  const [time, setTime] = useState<string | null | undefined>(undefined); // undefined = 안 바꿈, null = 시간 지우기
  const [repeat, setRepeat] = useState<Repeat | null>(null);
  const [photo, setPhoto] = useState<boolean | null>(null);
  const [archiving, setArchiving] = useState(false); // 「모두 보관」을 눌러 다시 묻는 중
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const patch: Record<string, unknown> = {
    ...(time !== undefined ? { dueTime: time } : {}),
    ...(repeat ? { frequency: repeat.frequency, weekday: repeat.weekday, ...(repeat.frequency === 'monthly' ? { monthWeek: repeat.monthWeek ?? 1 } : {}) } : {}),
    ...(photo !== null ? { photoRequired: photo } : {}),
  };
  const send = async (body: Record<string, unknown>) => {
    setSaving(true);
    if (await onSave(body)) onClose();
    else setSaving(false);
  };
  const pill = (on: boolean) => `h-9 rounded-full px-4 text-body ${on ? 'text-foreground ring-1 ring-inset ring-foreground' : 'text-muted-foreground hover:text-foreground'}`;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={`업무 ${count}개 바꾸기`}>
      <button type="button" aria-label="닫기" className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="relative w-full max-w-[520px] rounded-t-sheet bg-background px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-3 shadow-float sm:mb-6 sm:rounded-sheet">
        <div aria-hidden className="mx-auto mb-4 h-1 w-9 rounded-full bg-border" />
        <div className="flex items-center justify-between">
          <h3 className="text-title">업무 {count}개 바꾸기</h3>
          <span className="-mr-3">
            <CloseButton onClick={onClose} label="닫기" />
          </span>
        </div>
        <p className="mt-0.5 text-caption text-muted-foreground">고른 것만 바뀝니다</p>
        <p className="mt-5 text-caption text-muted-foreground">시간</p>
        <div className="flex items-center justify-between gap-4">
          <TimeSelect label="시간" step={5} value={time ?? null} onChange={setTime} className="h-10 w-24 text-body" />
          <button type="button" aria-pressed={time === null} className={pill(time === null)} onClick={() => setTime(time === null ? undefined : null)}>
            시간 지우기
          </button>
        </div>
        <p className="-mb-3 mt-4 text-caption text-muted-foreground">반복</p>
        <RepeatPicker value={repeat} onChange={(p) => setRepeat((cur) => ({ weekday: null, monthWeek: cur?.monthWeek, ...p }) as Repeat)} />
        <p className="mt-4 text-caption text-muted-foreground">사진</p>
        <div className="-ml-1 mt-1 flex gap-0.5">
          {([true, false] as const).map((v) => (
            <button key={String(v)} type="button" aria-pressed={photo === v} className={pill(photo === v)} onClick={() => setPhoto(photo === v ? null : v)}>
              {v ? '필수' : '없음'}
            </button>
          ))}
        </div>
        {/* 버튼은 업무 시트와 같은 모양(2026-12-16) — 반반 넓은 알약, 닫기는 오른쪽 위 × */}
        {archiving && (
          <p role="alert" className="mt-5 text-body">
            업무 {count}개를 정말 보관할까요?
            <span className="block text-caption text-muted-foreground">체크리스트에서 사라집니다. 보관함에서 하나씩 다시 꺼낼 수 있습니다.</span>
          </p>
        )}
        {archiving ? (
          // 「모두 보관」 자리에 취소를 둔다 — 빠르게 두 번 눌러도 보관되지 않게
          <div className="mt-4 flex gap-2">
            <button type="button" className="ta-btn h-12 flex-1" disabled={saving} onClick={() => setArchiving(false)}>
              취소
            </button>
            <button type="button" className="ta-btn-primary h-12 flex-1" disabled={saving} onClick={() => void send({ active: false })}>
              {count}개 보관
            </button>
          </div>
        ) : (
          <div className="mt-5 flex gap-2">
            <button type="button" className="ta-btn h-12 flex-1" disabled={saving} onClick={() => setArchiving(true)}>
              모두 보관
            </button>
            <button type="button" className="ta-btn-primary h-12 flex-1" disabled={saving || Object.keys(patch).length === 0} onClick={() => void send(patch)}>
              저장
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
