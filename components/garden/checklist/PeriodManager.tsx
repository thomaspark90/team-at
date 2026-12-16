'use client';

import { useCallback, useEffect, useState } from 'react';
import Dock from '@/components/ui/Dock';
import type { Period, PeriodData, PeriodTask } from '@/lib/checklist/period';
import type { StoreId } from '@/lib/types';
import PeriodTaskForm, { type PeriodTaskInput } from './PeriodTaskForm';
import { useRowDrag } from './useRowDrag';

// 주간 · 월간 업무 설정(2026-12-16) — 넣기 · 고치기 · 끌어서 순서 · 삭제. 바꿀 때마다 바로 저장된다.
const API = '/api/garden-checklist/period';

export default function PeriodManager({ store, period, onPeriod, startAdding = false }: { store: StoreId; period: Period; onPeriod: (p: Period) => void; startAdding?: boolean }) {
  const [data, setData] = useState<PeriodData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<{ task?: PeriodTask } | null>(startAdding ? {} : null);
  const [deleted, setDeleted] = useState<PeriodTask | null>(null);

  /** 성공하면 true — 실패 문구는 화면 위에 */
  const call = useCallback(async (url: string, init?: RequestInit): Promise<boolean> => {
    const r = await fetch(url, { cache: 'no-store', ...init }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok || !j || j.error) {
      setError(j?.error ?? '저장하지 못했습니다. 연결을 확인해 주세요.');
      return false;
    }
    setError(null);
    setData(j);
    return true;
  }, []);
  const save = (method: string, body: unknown) => call(`${API}/tasks`, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  useEffect(() => {
    setData(null);
    void call(`${API}?store=${store}`);
  }, [store, call]);
  useEffect(() => setDeleted(null), [store, period]);

  const tasks = data?.[period].tasks ?? [];
  const { dragId, over, handleProps } = useRowDrag((id, drop) => {
    const ids = tasks.map((t) => t.id).filter((x) => x !== id);
    ids.splice(ids.indexOf(drop.targetId) + (drop.place === 'after' ? 1 : 0), 0, id);
    setData((d) => d && { ...d, [period]: { ...d[period], tasks: ids.map((x) => tasks.find((t) => t.id === x)!) } });
    void save('PUT', { store, period, ids });
  });

  const remove = async (t: PeriodTask) => {
    if (await save('DELETE', { id: t.id })) {
      setForm(null);
      setDeleted(t);
    }
  };

  return (
    <div className="space-y-5">
      <p className="text-body text-muted-foreground">{period === 'week' ? '월요일부터 일요일 사이에' : '1일부터 말일 사이에'} 한 번 하면 되는 업무입니다.</p>
      {error && <p className="ta-error text-body">{error}</p>}
      {!data && !error && <p className="text-body text-muted-foreground">불러오는 중</p>}
      {data && tasks.length === 0 && <p className="text-body text-muted-foreground">아직 업무가 없습니다.</p>}
      {tasks.length > 0 && (
        <ul className="border-t border-foreground pt-1">
          {tasks.map((t) => (
            <li key={t.id} data-row-id={t.id} className={`relative flex items-center gap-x-3 py-1 ${dragId === t.id ? 'opacity-40' : ''}`}>
              {over?.targetId === t.id && dragId !== t.id && <span aria-hidden className={`absolute inset-x-0 h-0.5 bg-foreground ${over.place === 'before' ? 'top-0' : 'bottom-0'}`} />}
              <button type="button" aria-label={`${t.label} 끌어서 옮기기`} title="끌어서 옮기기" className="flex h-10 w-8 shrink-0 cursor-grab touch-none select-none items-center justify-center text-title text-muted-foreground active:cursor-grabbing" {...handleProps(t.id)}>
                ≡
              </button>
              <button type="button" className="flex min-h-12 min-w-0 flex-1 items-center justify-between gap-3 text-left hover:opacity-70" onClick={() => setForm({ task: t })}>
                <span className="min-w-0">
                  <span className="block text-body">{t.label}</span>
                  {t.detail && <span className="line-clamp-2 whitespace-pre-line text-caption text-muted-foreground">{t.detail}</span>}
                </span>
                <span className="shrink-0 text-caption text-muted-foreground">{t.photoRequired ? '사진 · 수정' : '수정'}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {deleted && (
        <p className="text-body text-muted-foreground">
          &apos;{deleted.label}&apos; 업무를 삭제했습니다. 지난 기록은 남습니다.{' '}
          <button type="button" className="min-h-10 text-foreground underline" onClick={async () => (await save('PATCH', { id: deleted.id, deleted: false })) && setDeleted(null)}>
            되돌리기
          </button>
        </p>
      )}
      {data && !form && (
        <Dock>
          <button type="button" className="ta-fab" onClick={() => setForm({})}>
            업무 추가
          </button>
        </Dock>
      )}
      {form && (
        <PeriodTaskForm
          key={form.task?.id ?? 'new'}
          task={form.task}
          title={form.task ? '업무 수정' : '업무 추가'}
          period={period}
          onClose={() => setForm(null)}
          onSave={async (v: PeriodTaskInput) => {
            const ok = await (form.task ? save('PATCH', { id: form.task.id, ...v }) : save('POST', { store, ...v }));
            if (ok && v.period !== period) onPeriod(v.period); // 고른 쪽 목록을 보여 준다
            return ok;
          }}
          onRemove={form.task ? () => remove(form.task!) : undefined}
        />
      )}
    </div>
  );
}
