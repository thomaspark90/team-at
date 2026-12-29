'use client';

import { useCallback, useEffect, useState } from 'react';
import Dock from '@/components/ui/Dock';
import { FREQUENCY, MONTH_WEEKS, PERIOD_LABEL, WEEK_ORDER, type Period } from '@/lib/checklist/period';
import type { ChecklistItem, ChecklistShift } from '@/lib/checklist/types';
import { kstToday } from '@/lib/teaching/kst';
import type { StoreId } from '@/lib/types';
import ItemForm, { type ItemBody } from './ItemForm';
import { WEEKDAYS } from './weekdays';

// 주간 · 월간 업무 설정(2026-12-16) — 모든 조의 업무를 하는 날 순서로. 저장은 오늘 업무와 같은 ../items. 정한 날 그 조 체크리스트에 뜬다.
const API = '/api/garden-checklist/items';

export default function PeriodManager({ store, period, onPeriod, startAdding = false }: { store: StoreId; period: Period; onPeriod: (p: Period) => void; startAdding?: boolean }) {
  const [items, setItems] = useState<ChecklistItem[] | null>(null);
  const [shifts, setShifts] = useState<ChecklistShift[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<{ item?: ChecklistItem } | null>(startAdding ? {} : null);
  const [deleted, setDeleted] = useState<ChecklistItem | null>(null);

  /** 성공하면 응답, 실패하면 null — 문구는 화면 위에 */
  const call = useCallback(async (url: string, init?: RequestInit) => {
    const r = await fetch(url, { cache: 'no-store', ...init }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok || !j || j.error) {
      setError(j?.error ?? '저장하지 못했습니다. 연결을 확인해 주세요.');
      return null;
    }
    setError(null);
    return j;
  }, []);
  const save = async (method: string, body: Record<string, unknown>): Promise<boolean> => {
    const j = await call(API, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (j?.item) setItems((cur) => [...(cur ?? []).filter((i) => i.id !== j.item.id), j.item]);
    return !!j;
  };

  useEffect(() => {
    let live = true;
    setItems(null);
    void call(`${API}?store=${store}`).then((j) => {
      if (!live || !j) return;
      setShifts(j.shifts ?? []);
      setItems(j.items);
    });
    return () => {
      live = false;
    };
  }, [store, call]);
  useEffect(() => setDeleted(null), [store, period]);

  const shiftAt = (i: ChecklistItem) => shifts.findIndex((s) => s.key === i.shiftType);
  const own = (items ?? [])
    .filter((i) => i.active && i.frequency === FREQUENCY[period] && shiftAt(i) >= 0)
    .sort((a, b) => shiftAt(a) - shiftAt(b) || (a.dueTime ?? '99').localeCompare(b.dueTime ?? '99') || a.id - b.id);
  const groups = (period === 'week' ? [0] : [1, 2, 3, 4, 5]).flatMap((week) =>
    WEEK_ORDER.map((day) => ({
      title: period === 'week' ? `매주 ${WEEKDAYS[day]}요일` : `${MONTH_WEEKS[week - 1]} ${WEEKDAYS[day]}요일`,
      items: own.filter((i) => i.weekday === day && (period === 'week' || (i.monthWeek ?? 1) === week)),
    })),
  );

  const remove = async (item: ChecklistItem) => {
    if (!(await save('DELETE', { id: item.id }))) return;
    setItems((cur) => (cur ?? []).filter((i) => i.id !== item.id));
    setForm(null);
    setDeleted(item);
  };

  return (
    <div className="space-y-5">
      {error && <p className="ta-error text-body">{error}</p>}
      {!items && !error && <p className="text-body text-muted-foreground">불러오는 중</p>}
      {items && own.length === 0 && <p className="text-body text-muted-foreground">아직 {PERIOD_LABEL[period]} 업무가 없습니다.</p>}
      <div className="space-y-10">
        {groups
          .filter((g) => g.items.length > 0)
          .map((g) => (
            <section key={g.title}>
              <h3 className="mb-1 border-b border-foreground pb-2 text-body">{g.title}</h3>
              <ul>
                {g.items.map((i) => (
                  <li key={i.id} className="py-1">
                    <button type="button" className="flex min-h-12 w-full items-center justify-between gap-3 text-left hover:opacity-70" onClick={() => setForm({ item: i })}>
                      <span className="min-w-0">
                        <span className="block text-body">{i.label}</span>
                        {i.detail && <span className="line-clamp-2 whitespace-pre-line text-caption text-muted-foreground">{i.detail}</span>}
                      </span>
                      <span className="tabular shrink-0 text-caption text-muted-foreground">
                        {[shifts[shiftAt(i)]?.name, i.dueTime, i.photoRequired && '사진'].filter(Boolean).join(' · ')}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
      </div>
      {deleted && (
        <p className="text-body text-muted-foreground">
          &apos;{deleted.label}&apos; 업무를 삭제했습니다. 지난 기록은 남습니다.{' '}
          <button type="button" className="min-h-10 text-foreground underline" onClick={async () => (await save('PATCH', { id: deleted.id, deleted: false })) && setDeleted(null)}>
            되돌리기
          </button>
        </p>
      )}
      {items && !form && (
        <Dock>
          <button type="button" className="ta-fab" onClick={() => setForm({})}>
            업무 추가
          </button>
        </Dock>
      )}
      {form && items && shifts.length > 0 && (
        <ItemForm
          key={form.item?.id ?? 'new'}
          item={form.item}
          sections={[]}
          schedule={{ kinds: ['week', 'month'], initial: period, shifts, shiftType: shifts[0].key, items, today: kstToday() }}
          onCancel={() => setForm(null)}
          onRemove={form.item ? () => void remove(form.item!) : undefined}
          onSave={async (body: ItemBody, keepOpen) => {
            const ok = await (form.item ? save('PATCH', { id: form.item.id, ...body }) : save('POST', { store, ...body }));
            if (!ok) return false;
            if (!keepOpen) setForm(null);
            const to: Period = body.frequency === 'monthly' ? 'month' : 'week';
            if (to !== period && !keepOpen) onPeriod(to); // 고른 쪽 목록을 보여 준다
            return true;
          }}
        />
      )}
    </div>
  );
}
