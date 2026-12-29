'use client';

import { useMemo, useRef, useState } from 'react';
import TimeSelect from '@/components/garden/checklist/TimeSelect';
import { fmtMd } from '@/lib/teaching/kst';
import { SCAN_STATUS_LABEL, fmtHm, itemsToSave, rowsFromScan, statusOf, toMin, type ScanRow, type ScanStatus } from '@/lib/schedule/scan-match';
import type { Shift, Staff } from '@/lib/schedule/types';
import type { StoreId } from '@/lib/types';

// 스케줄 이미지 읽기 → 확인 화면 → 확정(2026-12-15). 나은님이 보내는 스케줄 이미지를 그 주 계획으로 옮긴다.
// 이미 계획이 있는 사람·날짜는 덮어쓰지 않고 건너뛴다 — 화면에 「기존 계획 있음」으로 보이고 저장 API 도 다시 거른다.
const TONE: Record<ScanStatus, string> = {
  ok: 'ta-tone-ok',
  unknown: 'ta-tone-bad',
  invalid: 'ta-tone-bad',
  duplicate: 'ta-tone-bad',
  outside: 'ta-tone-warn',
  exists: 'ta-tone-warn',
  off: 'text-muted-foreground',
};

export default function ScanImport({
  store,
  weekStart,
  days,
  staff,
  planShifts,
  onApplied,
  triggerClass = 'ta-btn',
  hint,
}: {
  store: StoreId;
  weekStart: string;
  days: string[];
  staff: Staff[];
  planShifts: Shift[];
  onApplied: (notice: string) => void;
  triggerClass?: string; // 여는 버튼 모양 — 「⋯」 메뉴 안에서는 메뉴 줄(MENU_ITEM)
  hint?: string; // 메뉴 줄 아래 한 줄 설명
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<'read' | 'save' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<ScanRow[] | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  const existing = useMemo(() => new Set(planShifts.filter((s) => s.store === store).map((s) => `${s.staffId}|${s.date}`)), [planShifts, store]);
  const status = useMemo(() => (rows ? statusOf(rows, days, existing) : new Map<number, ScanStatus>()), [rows, days, existing]);
  const toSave = rows ? itemsToSave(rows, status) : [];
  const people = staff.filter((p) => p.active).sort((a, b) => Number(b.stores.includes(store)) - Number(a.stores.includes(store)) || a.name.localeCompare(b.name, 'ko'));
  const count = (k: ScanStatus) => (rows ?? []).filter((r) => status.get(r.id) === k).length;

  const read = async (file: File) => {
    setBusy('read');
    setError(null);
    setPreview(URL.createObjectURL(file));
    const fd = new FormData();
    fd.append('file', file);
    fd.append('store', store);
    fd.append('weekStart', weekStart);
    const r = await fetch('/api/garden-schedule/scan', { method: 'POST', body: fd });
    const j = await r.json().catch(() => ({ error: '읽지 못했습니다.' }));
    setBusy(null);
    if (!r.ok) return setError(j.error ?? '읽지 못했습니다.');
    if (!j.entries?.length) return setError('이미지에서 근무를 찾지 못했습니다. 더 선명한 이미지로 다시 올려 주세요.');
    const list = rowsFromScan(j.entries, staff).sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || (a.start ?? 0) - (b.start ?? 0));
    setRows(list);
  };

  const patch = (id: number, p: Partial<ScanRow>) => setRows((rs) => rs!.map((r) => (r.id === id ? { ...r, ...p } : r)));

  const close = () => {
    if (preview) URL.revokeObjectURL(preview);
    setRows(null);
    setPreview(null);
    setError(null);
  };

  const save = async () => {
    setBusy('save');
    setError(null);
    const r = await fetch('/api/garden-schedule/scan/apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ store, weekStart, items: toSave }),
    });
    const j = await r.json().catch(() => ({}));
    setBusy(null);
    if (!r.ok) return setError(j.error ?? '저장하지 못했습니다.');
    close();
    onApplied(`이미지에서 ${j.cells}칸을 계획에 넣었습니다.${j.skipped?.length ? ` 그새 계획이 생긴 ${j.skipped.length}칸은 건너뛰었습니다.` : ''} 확인 후 배포하세요.`);
  };

  return (
    <>
      <button type="button" className={triggerClass} disabled={busy === 'read'} onClick={() => fileRef.current?.click()}>
        {busy === 'read' ? '읽는 중…' : '이미지로 읽기'}
        {hint && <small className="block text-caption text-muted-foreground">{hint}</small>}
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) read(f);
        }}
      />
      {error && !rows && <span className="text-caption ta-tone-bad">{error}</span>}

      {rows && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/20 p-0 sm:items-center sm:p-4" onClick={close}>
          <div role="dialog" aria-modal="true" aria-label="이미지에서 읽은 근무 확인" className="ta-card relative flex max-h-[92vh] w-full max-w-[860px] flex-col" onClick={(e) => e.stopPropagation()}>
            <button type="button" aria-label="닫기" className="absolute right-4 top-3 flex h-10 w-10 items-center justify-center text-title text-muted-foreground" onClick={close}>×</button>
            <div className="space-y-1 pr-10">
              <h2 className="m-0 text-title">읽은 근무 확인</h2>
              <p className="m-0 break-keep text-caption text-muted-foreground">
                {fmtMd(days[0])} ~ {fmtMd(days[6])} 계획에 넣습니다. 이름·날짜·시간을 고칠 수 있고, 이미 계획이 있는 칸은 덮어쓰지 않습니다.
              </p>
              <p className="m-0 flex flex-wrap gap-x-3 text-caption">
                <span className="ta-tone-ok">저장 {toSave.length}</span>
                {count('exists') > 0 && <span className="ta-tone-warn">건너뜀 {count('exists')}</span>}
                {count('unknown') + count('invalid') + count('duplicate') > 0 && <span className="ta-tone-bad">확인 필요 {count('unknown') + count('invalid') + count('duplicate')}</span>}
                {count('off') > 0 && <span className="text-muted-foreground">휴무 {count('off')}</span>}
                {count('outside') > 0 && <span className="ta-tone-warn">이번 주 밖 {count('outside')}</span>}
              </p>
            </div>

            <div className="mt-4 grid min-h-0 flex-1 gap-4 overflow-y-auto md:grid-cols-[220px_1fr]">
              {preview && (
                <a href={preview} target="_blank" rel="noreferrer" className="hidden md:block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={preview} alt="올린 스케줄 이미지" className="w-full rounded-md" />
                </a>
              )}
              <ul className="m-0 list-none divide-y divide-border p-0">
                {rows.map((r) => {
                  const st = status.get(r.id) ?? 'ok';
                  const editable = st !== 'off';
                  return (
                    <li key={r.id} className={`flex flex-wrap items-center gap-x-3 gap-y-1 py-3 text-body ${r.include ? '' : 'opacity-50'}`}>
                      <input
                        type="checkbox"
                        aria-label="이 줄 넣기"
                        className="h-5 w-5 accent-foreground"
                        checked={r.include && st === 'ok'}
                        disabled={st !== 'ok'}
                        onChange={(e) => patch(r.id, { include: e.target.checked })}
                      />
                      <select
                        aria-label="근무자"
                        className={`ta-input w-[112px] ${r.staffId == null ? 'ta-tone-bad' : ''}`}
                        value={r.staffId ?? ''}
                        onChange={(e) => patch(r.id, { staffId: e.target.value ? Number(e.target.value) : null })}
                      >
                        <option value="">{r.name} ?</option>
                        {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                      <select aria-label="날짜" className="ta-input w-[108px] tabular" value={r.date ?? ''} onChange={(e) => patch(r.id, { date: e.target.value || null })}>
                        {(!r.date || !days.includes(r.date)) && <option value={r.date ?? ''}>{r.date ? fmtMd(r.date) : '날짜 ?'}</option>}
                        {days.map((d) => <option key={d} value={d}>{fmtMd(d)}</option>)}
                      </select>
                      {editable ? (
                        <span className="flex items-center gap-1 tabular">
                          <TimeSelect label="시작" value={fmtHm(r.start)} onChange={(v) => patch(r.id, { start: toMin(v) })} />
                          <span className="text-muted-foreground">–</span>
                          <TimeSelect label="끝" value={fmtHm(r.end)} onChange={(v) => patch(r.id, { end: toMin(v) })} />
                        </span>
                      ) : (
                        <span className="text-muted-foreground">휴무</span>
                      )}
                      <span className={`ml-auto text-caption ${TONE[st]}`}>{SCAN_STATUS_LABEL[st]}</span>
                      {r.raw && <span className="basis-full pl-8 text-caption text-muted-foreground">원문 「{r.name} {r.raw}」</span>}
                    </li>
                  );
                })}
              </ul>
            </div>

            {error && <p className="m-0 mt-3 text-body ta-tone-bad">{error}</p>}
            <div className="mt-4 flex items-center justify-end gap-2">
              <button type="button" className="ta-btn-primary" disabled={!toSave.length || busy === 'save'} onClick={save}>
                {busy === 'save' ? '저장 중…' : `확정 · ${toSave.length}칸`}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
