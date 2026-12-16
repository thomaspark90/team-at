'use client';

import { useRef, useState } from 'react';
import { CloseButton } from '@/components/nav/CloseLink';
import type { Period, PeriodTask } from '@/lib/checklist/period';
import PillTabs from './PillTabs';

// 주간 · 월간 업무 입력 시트(2026-12-16) — 오늘 업무의 ItemForm 과 같은 모양. 카테고리 · 시각이 없어 칸이 적다.
export interface PeriodTaskInput {
  period: Period;
  label: string;
  detail: string;
  photoRequired: boolean;
}
const FIELD = 'w-full border-b border-border bg-transparent text-body outline-none placeholder:text-muted-foreground/60 focus:border-foreground';

export default function PeriodTaskForm({ task, period: initial, title, onSave, onRemove, onClose }: { task?: PeriodTask; period: Period; title: string; onSave: (v: PeriodTaskInput) => Promise<boolean>; onRemove?: () => void; onClose: () => void }) {
  const [period, setPeriod] = useState<Period>(initial);
  const [label, setLabel] = useState(task?.label ?? '');
  const [detail, setDetail] = useState(task?.detail ?? '');
  const [photoRequired, setPhoto] = useState(task?.photoRequired ?? false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const labelRef = useRef<HTMLInputElement>(null);

  const save = async (next: boolean) => {
    setSaving(true);
    const ok = await onSave({ period, label, detail, photoRequired });
    setSaving(false);
    if (!ok) return setStatus('저장하지 못했습니다. 입력한 내용과 연결을 확인해 주세요.');
    if (!next) return onClose();
    setStatus(`'${label.trim()}' 업무를 저장했습니다.`);
    setLabel('');
    setDetail('');
    setPhoto(false);
    labelRef.current?.focus();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="닫기" className="absolute inset-0 bg-black/30" onClick={onClose} />
      <form
        className="relative max-h-[90dvh] w-full max-w-[520px] overflow-y-auto overscroll-contain rounded-t-sheet bg-background px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-3 shadow-float sm:mb-6 sm:rounded-sheet"
        onSubmit={(e) => {
          e.preventDefault();
          void save(false);
        }}
      >
        <div aria-hidden className="mx-auto mb-4 h-1 w-9 rounded-full bg-border" />
        <div className="flex items-center justify-between">
          <h3 className="text-title">{title}</h3>
          <span className="-mr-3">
            <CloseButton onClick={onClose} label="닫기" />
          </span>
        </div>
        <div className="mt-4">
          <PillTabs<Period> ariaLabel="업무 종류" items={[{ id: 'week', label: '주간' }, { id: 'month', label: '월간' }]} value={period} onSelect={setPeriod} />
          <p className="mt-2 text-caption text-muted-foreground">{period === 'week' ? '월요일부터 일요일 사이에 한 번 하면 됩니다.' : '1일부터 말일 사이에 한 번 하면 됩니다.'}</p>
        </div>
        <label className="mt-4 block">
          <span className="block text-caption text-muted-foreground">업무</span>
          <input ref={labelRef} className={`${FIELD} h-10`} value={label} onChange={(e) => setLabel(e.target.value)} maxLength={120} autoComplete="off" autoFocus />
        </label>
        <label className="mt-3 block">
          <span className="block text-caption text-muted-foreground">하는 방법 (선택)</span>
          <textarea className={`${FIELD} min-h-24 resize-y py-2`} value={detail} onChange={(e) => setDetail(e.target.value)} maxLength={1000} />
        </label>
        <button type="button" role="switch" aria-checked={photoRequired} onClick={() => setPhoto((v) => !v)} className="mt-4 flex min-h-11 w-full items-center justify-between text-body">
          사진 필수
          <span aria-hidden className={`relative h-6 w-10 rounded-full transition-colors ${photoRequired ? 'bg-foreground' : 'bg-border'}`}>
            <span className={`absolute top-[3px] h-[18px] w-[18px] rounded-full bg-background transition-[left] ${photoRequired ? 'left-[19px]' : 'left-[3px]'}`} />
          </span>
        </button>
        {status && (
          <p role="status" className="mt-3 text-caption text-muted-foreground">
            {status}
          </p>
        )}
        <div className="mt-5 flex gap-2">
          {onRemove ? (
            <button type="button" className="ta-btn h-12 flex-1" onClick={onRemove} disabled={saving}>
              삭제
            </button>
          ) : (
            <button type="button" className="ta-btn h-12 flex-1" onClick={() => void save(true)} disabled={saving || !label.trim()}>
              다음 업무 추가
            </button>
          )}
          <button type="submit" className="ta-btn-primary h-12 flex-1" disabled={saving || !label.trim()}>
            저장
          </button>
        </div>
      </form>
    </div>
  );
}
