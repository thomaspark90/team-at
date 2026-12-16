'use client';

import { useCallback, useEffect, useState } from 'react';
import { categoryOf, groupBySection } from '@/lib/checklist/logic';
import { insertAtSectionEnd, moveItem, moveSectionTo, renameSection, renumber, type DropTarget } from '@/lib/checklist/ordering';
import type { ChecklistCategory, ChecklistItem, ChecklistShift, ShiftType } from '@/lib/checklist/types';
import { hasPeriod, type Period } from '@/lib/checklist/period';
import type { ItemDraft } from '@/lib/checklist/drafts';
import type { StoreId } from '@/lib/types';
import CategoryManager from './CategoryManager';
import DeadlineEditor from './DeadlineEditor';
import BulkSheet from './BulkSheet';
import CheckDot from './CheckDot';
import FillSheet from './FillSheet';
import { freqText } from './freqText';
import ItemForm from './ItemForm';
import Dock from '@/components/ui/Dock';
import Chevron from './Chevron';
import ItemSheet from './ItemSheet';
import PillTabs from './PillTabs';
import ShiftManager from './ShiftManager';
import SuggestionInbox from './SuggestionInbox';
import TimeSelect from './TimeSelect';
import { useRowDrag } from './useRowDrag';

// 항목 관리 — 추가·삭제·끌어서 순서 바꾸기·구역 이동·사진 필수·보관/꺼내기. 저장은 바꿀 때마다 바로.
// 지점 버튼은 내가 관리하는 지점만(운영진은 전 지점, 관리 담당은 지정된 지점 — 2026-12-04).
// 보관(active=false)한 항목은 체크리스트에 나오지 않고 아래 '보관함'에 모인다. 순서 저장은 [사용 중 … , 보관 …] 순으로 통째로 보낸다.

const json = (method: string, body: unknown) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const API = '/api/garden-checklist/items';

// 지점은 거의 안 바꾸는 값이라 화면 머리(제목 오른쪽)의 드롭다운으로 뺐다(2026-12-11) — 페이지가 store 를 들고 있고, 맡은 지점 목록은 onManageStores 로 올려 준다.
export default function ChecklistItemManager({ store, onStore: setStore, onManageStores }: { store: StoreId; onStore: (s: StoreId) => void; onManageStores?: (s: StoreId[]) => void }) {
  const [shiftType, setShiftType] = useState<ShiftType>('open');
  const [shifts, setShifts] = useState<ChecklistShift[]>([]); // 그 지점의 조 — 직접 만든다(2026-12-11)
  const [items, setItems] = useState<ChecklistItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [sheetId, setSheetId] = useState<number | null>(null); // 「⋯」으로 연 항목 설정 시트
  const [adding, setAdding] = useState<{ section: string } | null>(null);
  const [renaming, setRenaming] = useState<number | null>(null);
  const [filling, setFilling] = useState(false); // 여러 개 넣기 시트
  const [selected, setSelected] = useState<Set<number> | null>(null); // null = 고르기 꺼짐
  const [bulkOpen, setBulkOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [deleted, setDeleted] = useState<ChecklistItem | null>(null);
  const [manageStores, setManageStores] = useState<StoreId[]>([]);
  const [showArchive, setShowArchive] = useState(false);
  const [categories, setCategories] = useState<ChecklistCategory[]>([]);
  const [deadlines, setDeadlines] = useState<(string | null)[]>([]);
  const [manual, setManual] = useState<(string | null)[]>([]); // 직접 정한 기한만
  const [openSuggestions, setOpenSuggestions] = useState<Map<number, number>>(new Map()); // 항목별 대기 중인 제안 수
  // 알림을 눌러 들어오면(?tab=suggestions) 제안함을 펼쳐 둔다
  // 설정 상자에서 펼친 칸 — 한 번에 하나. 알림 링크(?tab=suggestions)로 들어오면 의견이 펼쳐져 있다
  type CellKey = 'shift' | 'part' | 'deadline' | 'opinion';
  const [openCell, setOpenCell] = useState<CellKey | null>(() => (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('tab') === 'suggestions' ? 'opinion' : null));
  const cell = (k: CellKey) => ({ open: openCell === k, dim: openCell !== null && openCell !== k, onToggle: () => setOpenCell((cur) => (cur === k ? null : k)) });

  /** 조 목록을 받아 넣는다 — 보던 조가 없어졌으면 첫 조로 */
  const applyShifts = (list: ChecklistShift[]) => {
    setShifts(list);
    setShiftType((cur) => (list.some((s) => s.key === cur) ? cur : (list[0]?.key ?? cur)));
  };
  const shiftCall = async (method: string, body: Record<string, unknown>) => {
    const r = await fetch('/api/garden-checklist/shifts', json(method, { store, ...body })).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok || !j) {
      setError(j?.error ?? '저장하지 못했습니다. 연결을 확인해 주세요.');
      return false;
    }
    setError(null);
    applyShifts(j.shifts ?? []);
    return true;
  };

  const load = useCallback(async () => {
    const r = await fetch(`${API}?store=${store}`, { cache: 'no-store' }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok || !j || j.error) return setError(j?.error ?? '불러오지 못했습니다.');
    setError(null);
    setManageStores(j.manageStores ?? []);
    onManageStores?.(j.manageStores ?? []);
    // 맡지 않은 지점을 물었으면 서버가 맡은 지점으로 바꿔 준다
    if (j.store !== store) return setStore(j.store);
    setCategories(j.categories ?? []);
    setDeadlines(j.deadlines ?? []);
    setManual(j.manual ?? []);
    applyShifts(j.shifts ?? []);
    setItems(j.items);
  }, [store]);

  useEffect(() => {
    setItems(null);
    setDeleted(null);
    setSelected(null);
    setNotice(null);
    load();
  }, [load]);

  const others = (items ?? []).filter((i) => i.shiftType !== shiftType);
  const all = (items ?? []).filter((i) => i.shiftType === shiftType).sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  const shown = all.filter((i) => i.active); // 사용 중 — 화면의 구역·순서 조작 대상
  const archived = all.filter((i) => !i.active);
  const groups = groupBySection(shown);

  const patch = async (id: number, body: Record<string, unknown>) => {
    const r = await fetch(API, json('PATCH', { id, ...body })).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok) {
      setError(j?.error ?? '저장하지 못했습니다. 연결을 확인해 주세요.');
      return false;
    }
    setError(null);
    setItems((cur) => {
      const list = cur ?? [];
      return list.some((i) => i.id === id) ? list.map((i) => (i.id === id ? j.item : i)) : [...list, j.item];
    });
    return true;
  };

  /** 순서 저장 — 사용 중 목록(next) 뒤에 보관 항목을 붙여 통째로. 화면을 먼저 바꾸고, 실패하면 서버 값으로 되돌린다. */
  const saveOrder = async (live: ChecklistItem[], rest: ChecklistItem[] = archived) => {
    const next = [...live, ...rest];
    setItems([...others, ...renumber(next)]);
    const r = await fetch(`${API}/reorder`, json('POST', { store, shiftType, order: next.map((i) => ({ id: i.id, section: i.section })) })).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok) {
      setError(j?.error ?? '순서를 저장하지 못했습니다. 연결을 확인해 주세요.');
      await load();
      return false;
    }
    setError(null);
    setItems(j.items);
    return true;
  };

  /** 업무 추가 — keepOpen 이면 시트를 닫지 않는다(다음 업무를 이어서 넣기) */
  const add = async (body: Record<string, unknown>, keepOpen = false) => {
    const r = await fetch(API, json('POST', { store, shiftType, ...body })).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok) {
      setError(j?.error ?? '추가하지 못했습니다.');
      return false;
    }
    if (!keepOpen) setAdding(null);
    // 업무는 이미 저장됐다 — 순서 저장만 실패해도 성공으로 돌려준다(다시 눌러 같은 업무가 두 번 들어가지 않게)
    await saveOrder(insertAtSectionEnd(shown, j.item as ChecklistItem));
    return true;
  };

  /** 업무 추가에서 주간 · 월간을 고른 경우(2026-12-16) — 저장하는 곳이 다르다 */
  const addPeriod = async (period: Period, body: Record<string, unknown>, keepOpen: boolean) => {
    const r = await fetch('/api/garden-checklist/period/tasks', json('POST', { store, period, ...body })).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok || !j) {
      setError(j?.error ?? '추가하지 못했습니다.');
      return false;
    }
    setError(null);
    if (!keepOpen) setAdding(null);
    setNotice(`'${String(body.label).trim()}' 업무를 ${period === 'week' ? '주간' : '월간'}에 넣었습니다.`);
    return true;
  };

  /** 여러 개 넣기 · 바꾸기 — 서버가 그 지점 업무를 통째로 돌려준다 */
  const bulkCall = async (method: 'POST' | 'PATCH', body: Record<string, unknown>) => {
    const r = await fetch(`${API}/bulk`, json(method, { store, ...body })).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok || !j) {
      setError(j?.error ?? '저장하지 못했습니다. 연결을 확인해 주세요.');
      return null;
    }
    setError(null);
    setItems(j.items);
    return j as { added?: number; skipped?: number };
  };
  const fill = async (drafts: ItemDraft[]) => {
    const r = await bulkCall('POST', { shiftType, items: drafts });
    if (r) setNotice(`업무 ${r.added}개를 넣었습니다.${r.skipped ? ` 이미 있는 ${r.skipped}개는 건너뛰었습니다.` : ''}`);
    return !!r;
  };
  const bulkPatch = async (patch: Record<string, unknown>) => {
    const ids = shown.filter((i) => selected?.has(i.id)).map((i) => i.id);
    const ok = !!(await bulkCall('PATCH', { ids, patch }));
    if (ok) setSelected(null);
    return ok;
  };
  const toggleSelect = (ids: number[]) =>
    setSelected((cur) => {
      const next = new Set(cur);
      const allOn = ids.every((id) => next.has(id));
      ids.forEach((id) => (allOn ? next.delete(id) : next.add(id)));
      return next;
    });
  const selectedCount = shown.filter((i) => selected?.has(i.id)).length;

  const remove = async (item: ChecklistItem) => {
    const r = await fetch(API, json('DELETE', { id: item.id })).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok) return setError(j?.error ?? '삭제하지 못했습니다.');
    setError(null);
    setItems((cur) => (cur ?? []).filter((i) => i.id !== item.id));
    setDeleted(item);
  };

  const undoDelete = async () => {
    if (deleted && (await patch(deleted.id, { deleted: false }))) setDeleted(null);
  };

  /** 보관 — 체크리스트에서 빠지고 보관함으로. 지난 기록은 그대로. */
  const archive = async (item: ChecklistItem) => {
    if (await patch(item.id, { active: false })) setShowArchive(true);
  };

  /** 꺼내기 — 원래 구역의 끝으로 돌려놓는다(구역이 없어졌으면 맨 끝에 그 구역으로). */
  const restore = async (item: ChecklistItem) => {
    if (!(await patch(item.id, { active: true }))) return;
    await saveOrder(
      insertAtSectionEnd(shown, { ...item, active: true }),
      archived.filter((i) => i.id !== item.id),
    );
  };

  /** 카테고리 추가·이름·삭제·구역 지정 — 서버가 카테고리와 항목을 함께 돌려준다 */
  const categoryCall = async (method: string, body: Record<string, unknown>) => {
    const r = await fetch('/api/garden-checklist/categories', json(method, body)).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok) {
      setError(j?.error ?? '저장하지 못했습니다. 연결을 확인해 주세요.');
      return false;
    }
    setError(null);
    setCategories(j.categories);
    setItems(j.items);
    return true;
  };

  const saveDeadline = async (weekday: number, time: string | null) => {
    const r = await fetch('/api/garden-checklist/deadlines', json('PUT', { store, weekday, time })).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok) {
      setError(j?.error ?? '저장하지 못했습니다. 연결을 확인해 주세요.');
      return false;
    }
    setError(null);
    setDeadlines(j.deadlines);
    setManual(j.manual);
    return true;
  };

  // 업무 끌기 — 카테고리 안은 시각 순이 먼저라, 끌어서 정한 순서는 시각이 같거나 없는 업무끼리에서 보인다. 다른 카테고리로도 옮겨진다
  const { dragId, over, handleProps } = useRowDrag((id: number, drop: DropTarget) => void saveOrder(moveItem(shown, id, drop)));
  // 묶음(카테고리)도 손잡이로 끌어서 옮긴다 — 대상은 data-group-index
  const groupDrag = useRowDrag((from: number, drop: DropTarget) => void saveOrder(moveSectionTo(shown, from, drop)), 'groupIndex');

  return (
    <div className="space-y-5">
      {/* 설정 상자(2026-12-11 시안 C) — 체크 화면 머리 카드와 같은 연회색 상자. 위엔 조 알약과 +, 아래엔 조 · 파트 · 체크 기한 · 의견 칸(운영시간은 가든 설정, 2026-12-15). 칸을 누르면 상자 안에서 펼쳐진다(한 번에 하나) */}
      <section className="rounded-surface bg-muted/50 px-5 pb-4 pt-4">
        <div className="flex items-center justify-between gap-3">
        <PillTabs<ShiftType>
          ariaLabel="조"
          items={shifts.map((s) => ({ id: s.key, label: s.name }))}
          value={shiftType}
          onSelect={(id) => {
            setShiftType(id);
            setEditing(null);
            setAdding(null);
            setRenaming(null);
            setSelected(null);
            setNotice(null);
          }}
        />
        {/* 카테고리 머리의 +(업무 추가)와 같은 모양 · 같은 자리 — 위의 + 는 새 카테고리(2026-12-11 시안 A) */}
        <button type="button" aria-label="새 카테고리 추가" title="새 카테고리 추가" className="flex h-10 w-10 shrink-0 items-center justify-center text-title leading-none text-muted-foreground hover:text-foreground" onClick={() => setAdding({ section: '' })}>
          +
        </button>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2">
        {items !== null && shifts.length > 0 && (
          <ShiftManager
            shifts={shifts}
            {...cell('shift')}
            onAdd={(name) => shiftCall('POST', { name })}
            onRename={(key, name) => shiftCall('PATCH', { key, name })}
            onReorder={(order) => shiftCall('PUT', { order })}
            onRemove={(key) => shiftCall('DELETE', { key })}
          />
        )}
        {items !== null && categories.length > 0 && (
          <CategoryManager
            categories={categories}
            {...cell('part')}
            onAdd={(name) => categoryCall('POST', { store, name })}
            onRename={(id, name) => categoryCall('PATCH', { id, name })}
            onRemove={(id) => categoryCall('DELETE', { id })}
          />
        )}
        {items !== null && deadlines.length === 7 && <DeadlineEditor deadlines={deadlines} manual={manual} onSave={saveDeadline} {...cell('deadline')} />}
        {manageStores.includes(store) && <SuggestionInbox store={store} onCounts={setOpenSuggestions} {...cell('opinion')} />}
        </div>
      </section>
      {items !== null && (
        <div className="flex justify-end gap-6 text-body text-muted-foreground">
          <button type="button" className="min-h-10 hover:text-foreground" onClick={() => setFilling(true)}>
            여러 개 넣기
          </button>
          {shown.length > 1 && (
            <button type="button" className="min-h-10 hover:text-foreground" aria-pressed={selected !== null} onClick={() => setSelected(selected ? null : new Set())}>
              {selected ? '고르기 끝' : '고르기'}
            </button>
          )}
        </div>
      )}
      {notice && <p className="text-body text-muted-foreground">{notice}</p>}
      {error && <p className="ta-error text-body">{error}</p>}
      {items === null && !error && <p className="text-body text-muted-foreground">불러오는 중</p>}
      {groups.map((g, groupIndex) => (
        <section
          key={`${groupIndex}-${g.section}`}
          data-group-index={groupIndex}
          className={`relative pt-4 ${groupDrag.dragId === groupIndex ? 'opacity-40' : ''}`}
        >
          {groupDrag.over?.targetId === groupIndex && groupDrag.dragId !== groupIndex && groupDrag.dragId !== null && (
            <span aria-hidden className={`absolute inset-x-0 h-0.5 bg-foreground ${groupDrag.over.place === 'before' ? 'top-0' : '-bottom-2'}`} />
          )}
          {/* 머리(시안 B · 2026-12-11) — 상자 · 버튼 없이: ≡ 끌어서 순서, 이름을 누르면 고치기, 이름 아래에서 탭 고르기, + 로 업무 추가 */}
          <div className="flex items-center gap-x-3 border-b border-foreground pb-1.5">
            <button
              type="button"
              aria-label={`${g.section} 카테고리 끌어서 옮기기`}
              title="끌어서 옮기기"
              className="flex h-10 w-8 shrink-0 cursor-grab touch-none select-none items-center justify-center text-title text-muted-foreground active:cursor-grabbing"
              {...groupDrag.handleProps(groupIndex)}
            >
              ≡
            </button>
            <div className="min-w-0 flex-1">
              {renaming === groupIndex ? (
                <input
                  aria-label="카테고리 이름"
                  className="h-8 w-full border-b border-foreground bg-transparent text-body outline-none"
                  defaultValue={g.section}
                  maxLength={120}
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') e.currentTarget.value = g.section;
                    if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
                  }}
                  onBlur={async (e) => {
                    const name = e.currentTarget.value.trim();
                    if (name && name !== g.section) await saveOrder(renameSection(shown, groupIndex, name));
                    setRenaming(null);
                  }}
                />
              ) : (
                <button type="button" className="block min-h-8 max-w-full cursor-text truncate text-left text-body" title="눌러서 이름 고치기" onClick={() => setRenaming(groupIndex)}>
                  {g.section}
                </button>
              )}
            </div>
            {/* 파트는 이름과 + 사이 — 작은 회색 글자(2026-12-11 시안 A) */}
            {categories.length > 1 && (
              <label className="flex shrink-0 items-center gap-1 text-caption text-muted-foreground">
                <select
                  aria-label={`${g.section} 카테고리의 파트`}
                  className="cursor-pointer appearance-none bg-transparent pr-1 outline-none [field-sizing:content]"
                  value={categoryOf(g.items[0], categories) ?? ''}
                  onChange={(e) => categoryCall('PUT', { store, shiftType, section: g.section, categoryId: Number(e.target.value) })}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <Chevron />
              </label>
            )}
            {selected && (
              <button type="button" className="min-h-10 shrink-0 text-caption text-muted-foreground hover:text-foreground" onClick={() => toggleSelect(g.items.map((i) => i.id))}>
                {g.items.every((i) => selected.has(i.id)) ? '모두 빼기' : '모두 고르기'}
              </button>
            )}
            <button type="button" aria-label={`${g.section}에 업무 추가`} title="업무 추가" className="flex h-10 w-10 shrink-0 items-center justify-center text-title leading-none text-muted-foreground hover:text-foreground" onClick={() => setAdding({ section: g.section })}>
              +
            </button>
          </div>
          <ul className="mt-1">
            {g.items.map((item) => {
              return (
                <li key={item.id} data-row-id={item.id} className={`relative py-1 ${dragId === item.id ? 'opacity-40' : ''}`}>
                  {over?.targetId === item.id && dragId !== item.id && <span aria-hidden className={`absolute inset-x-0 h-0.5 bg-foreground ${over.place === 'before' ? 'top-0' : 'bottom-0'}`} />}
                    <div className="flex items-center gap-x-3">
                      {/* ≡ 끌기 · 시각 · 이름 순(2026-12-12) */}
                      {selected ? (
                        <button type="button" role="checkbox" aria-checked={selected.has(item.id)} aria-label={`${item.label} 고르기`} className="flex h-10 w-8 shrink-0 items-center justify-center" onClick={() => toggleSelect([item.id])}>
                          <CheckDot on={selected.has(item.id)} />
                        </button>
                      ) : (
                      <button
                        type="button"
                        aria-label={`${item.label} 끌어서 옮기기`}
                        title="끌어서 옮기기"
                        className="flex h-10 w-8 shrink-0 cursor-grab touch-none select-none items-center justify-center text-title text-muted-foreground active:cursor-grabbing"
                        {...handleProps(item.id)}
                      >
                        ≡
                      </button>
                      )}
                      <TimeSelect label={`${item.label} 시간`} step={5} value={item.dueTime} onChange={(v) => void patch(item.id, { dueTime: v })} className="h-10 w-11 shrink-0 text-caption" />
                      <div className="min-w-0 flex-1">
                        <p className="text-body">
                          {item.label}
                          {item.origin === 'proposal' && <span className="ml-2 text-caption ta-tone-warn">제안</span>}
                          {openSuggestions.has(item.id) && <span className="ml-2 text-caption ta-tone-warn">새 의견 {openSuggestions.get(item.id)}</span>}
                        </p>
                        {item.detail && <p className="line-clamp-2 whitespace-pre-line text-caption text-muted-foreground">{item.detail}</p>}
                      </div>
                      {/* 반복 · 사진은 이름과 ⋯ 사이 — 누르면 ⋯ 와 같은 시트 */}
                      <button type="button" className="min-h-10 shrink-0 whitespace-nowrap text-caption text-muted-foreground hover:text-foreground" title="반복 바꾸기" onClick={() => setSheetId(item.id)}>
                        {freqText(item)}
                        {item.photoRequired && ' · 사진'}
                      </button>
                      <button type="button" aria-label={`${item.label} 설정`} title="설정" className="flex h-10 w-10 shrink-0 items-center justify-center text-title leading-none text-muted-foreground hover:text-foreground" onClick={() => setSheetId(item.id)}>
                        <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                          <circle cx="3" cy="8" r="1.1" />
                          <circle cx="8" cy="8" r="1.1" />
                          <circle cx="13" cy="8" r="1.1" />
                        </svg>
                      </button>
                    </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {/* 보관함 — 상자 없이 가는 선 아래 한 줄, 누르면 펼친다. 줄마다 글자 버튼 「꺼내기」 「삭제」(2026-12-11) */}
      {archived.length > 0 && (
        <section className="pt-4">
          <button type="button" className="flex min-h-11 w-full items-center justify-between border-b border-border text-left" aria-expanded={showArchive} onClick={() => setShowArchive((v) => !v)}>
            <span className="text-body text-muted-foreground">보관함 {archived.length}</span>
            <span className="flex h-10 w-10 items-center justify-center text-muted-foreground">
              <Chevron open={showArchive} />
            </span>
          </button>
          {showArchive && (
            <ul className="mt-1">
              {archived.map((item) => (
                <li key={item.id} className="flex items-center gap-x-5 py-1">
                  <div className="min-w-0 flex-1 text-muted-foreground">
                    <p className="truncate text-body">{item.label}</p>
                    <p className="truncate text-caption">
                      {item.section} · {freqText(item)}
                    </p>
                  </div>
                  <button type="button" className="min-h-10 shrink-0 text-body hover:opacity-70" onClick={() => restore(item)}>
                    꺼내기
                  </button>
                  <button type="button" className="min-h-10 shrink-0 text-body text-muted-foreground hover:text-foreground" onClick={() => remove(item)}>
                    삭제
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {/* 삭제 안내 · 되돌리기 — 목록 맨 아래(2026-12-11) */}
      {deleted && (
        <p className="text-body text-muted-foreground">
          &apos;{deleted.label}&apos; 업무를 삭제했습니다. 지난 기록은 남습니다.{' '}
          <button type="button" className="min-h-9 text-foreground underline" onClick={undoDelete}>
            되돌리기
          </button>
        </p>
      )}
      {selected && selectedCount > 0 && !bulkOpen && (
        <Dock>
          <button type="button" className="ta-fab" onClick={() => setBulkOpen(true)}>
            {selectedCount}개 바꾸기
          </button>
        </Dock>
      )}
      {bulkOpen && <BulkSheet count={selectedCount} onSave={bulkPatch} onClose={() => setBulkOpen(false)} />}
      {filling && <FillSheet store={store} shiftType={shiftType} shiftName={shifts.find((s) => s.key === shiftType)?.name ?? ''} existing={all} onSave={fill} onClose={() => setFilling(false)} />}
      {/* 입력은 아래 시트 하나(2026-12-11 시안 C1) — 새 카테고리 · 업무 추가 · 업무 수정이 같이 쓴다 */}
      {adding && <ItemForm key={`add-${adding.section}`} defaultSection={adding.section} sections={groups.map((g) => g.section)} onCancel={() => setAdding(null)} onSave={add} onSavePeriod={hasPeriod(store) ? addPeriod : undefined} />}
      {(() => {
        const item = editing === null ? undefined : (items ?? []).find((i) => i.id === editing);
        if (!item) return null;
        return (
          <ItemForm
            key={`edit-${item.id}`}
            item={item}
            sections={groups.map((g) => g.section)}
            onCancel={() => setEditing(null)}
            onSave={async (body) => {
              const ok = await patch(item.id, body);
              if (ok) setEditing(null);
              return ok;
            }}
          />
        );
      })()}
      {(() => {
        const it = shown.find((i) => i.id === sheetId);
        if (!it) return null;
        const close = () => setSheetId(null);
        return (
          <ItemSheet
            item={it}
            onPatch={(body) => void patch(it.id, body)}
            onEdit={() => (close(), setEditing(it.id))}
            onArchive={() => (close(), void archive(it))}
            onRemove={() => (close(), void remove(it))}
            onClose={close}
          />
        );
      })()}
    </div>
  );
}
