'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { PeriodCheck, PeriodData, PeriodTask } from '@/lib/checklist/period';
import type { StoreId } from '@/lib/types';

// 주간 · 월간 업무의 상태(2026-12-16) — 누르면 바로 보이고 저장은 뒤에서 한다. 실패하면 되돌리고 문구를 남긴다. 다른 기기의 체크는 30초마다.
// onSaved: 저장이 끝난 체크(취소는 null) — 오늘 업무면 보드가 그 조의 장에도 바로 반영한다.
const API = '/api/garden-checklist/period';
const OFFLINE = '저장하지 못했습니다. 연결을 확인해 주세요.';

export function usePeriod(store: StoreId | undefined, enabled: boolean, onSaved: (task: PeriodTask, check: PeriodCheck | null) => void) {
  const [data, setData] = useState<PeriodData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState<Record<string, string>>({});
  const version = useRef(0); // 저장 전에 떠난 조회가 방금 한 체크를 지우지 않게
  const saving = useRef(new Set<string>());
  const saved = useRef(onSaved);
  saved.current = onSaved;

  const load = useCallback(
    async (quiet = false) => {
      if (!store || !enabled) return;
      const at = version.current;
      const r = await fetch(`${API}?store=${store}`, { cache: 'no-store' }).catch(() => null);
      const j = await r?.json().catch(() => null);
      if (version.current !== at || saving.current.size > 0) return;
      if (!r?.ok || !j || j.error) return quiet ? undefined : setError(j?.error ?? '불러오지 못했습니다.');
      setError(null);
      setData(j);
    },
    [store, enabled],
  );

  useEffect(() => {
    version.current++;
    setData(null);
    setError(null);
    setFailed({});
    if (!store || !enabled) return;
    void load();
    const tick = () => document.visibilityState === 'visible' && void load(true);
    const timer = setInterval(tick, 30_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [store, enabled, load]);

  const put = useCallback((key: string, check: PeriodCheck | null) => {
    version.current++;
    const swap = (tasks: PeriodTask[]) => tasks.map((t) => (t.key === key ? { ...t, check } : t));
    setData((d) => d && { ...d, week: { ...d.week, tasks: swap(d.week.tasks) }, month: { ...d.month, tasks: swap(d.month.tasks) } });
  }, []);

  /** 체크 · 취소 — 같은 업무를 저장하는 중이면 무시한다 */
  const toggle = useCallback(
    async (task: PeriodTask, who: { name: string; staffId?: number }, today: string) => {
      if (!store || saving.current.has(task.key)) return;
      saving.current.add(task.key);
      setFailed(({ [task.key]: _, ...rest }) => rest);
      const done = !task.check;
      put(task.key, done ? { id: 0, source: 'run', byName: who.name, doneAt: new Date().toISOString(), doneOn: today, hasPhoto: false, photoExpired: false, clearable: true, pending: true } : null);
      const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ store, itemId: task.itemId, due: task.due, action: done ? 'done' : 'clear', staffId: who.staffId }) }).catch(() => null);
      const j = await r?.json().catch(() => null);
      saving.current.delete(task.key);
      if (r?.ok && j) {
        put(task.key, j.check);
        return saved.current(task, j.check);
      }
      put(task.key, task.check);
      setFailed((f) => ({ ...f, [task.key]: j?.error ?? OFFLINE }));
    },
    [store, put],
  );

  /** 사진 올리기 — 실패 문구 또는 null(CameraCapture 규약) */
  const upload = useCallback(
    async (task: PeriodTask, photo: Blob, staffId?: number): Promise<string | null> => {
      const form = new FormData();
      form.append('photo', new File([photo], 'photo.jpg', { type: 'image/jpeg' }));
      form.append('store', store ?? '');
      form.append('itemId', String(task.itemId));
      form.append('due', task.due);
      if (staffId) form.append('staffId', String(staffId));
      const r = await fetch(`${API}/photo`, { method: 'POST', body: form }).catch(() => null);
      const j = await r?.json().catch(() => null);
      if (!r?.ok || !j) return j?.error ?? '사진을 올리지 못했습니다. 연결을 확인해 주세요.';
      put(task.key, j.check);
      saved.current(task, j.check);
      return null;
    },
    [store, put],
  );

  return { data, error, failed, toggle, upload, reload: load };
}
