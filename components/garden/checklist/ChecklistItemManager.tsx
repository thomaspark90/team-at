'use client';

import { useCallback, useEffect, useState } from 'react';
import { categoryOf, groupBySection } from '@/lib/checklist/logic';
import { insertAtSectionEnd, moveItem, moveSectionTo, renameSection, renumber, type DropTarget } from '@/lib/checklist/ordering';
import type { ChecklistCategory, ChecklistItem, ChecklistShift, ShiftType } from '@/lib/checklist/types';
import { STORES, type StoreId } from '@/lib/types';
import CategoryManager from './CategoryManager';
import DeadlineEditor from './DeadlineEditor';
import ItemForm, { WEEKDAYS } from './ItemForm';
import ItemSheet from './ItemSheet';
import PillTabs from './PillTabs';
import ShiftManager from './ShiftManager';
import SuggestionInbox from './SuggestionInbox';
import UnderlineTabs from './UnderlineTabs';
import { useRowDrag } from './useRowDrag';

// 항목 관리 — 추가·삭제·끌어서 순서 바꾸기·구역 이동·사진 필수·보관/꺼내기. 저장은 바꿀 때마다 바로.
// 지점 버튼은 내가 관리하는 지점만(운영진은 전 지점, 관리 담당은 지정된 지점 — 2026-12-04).
// 보관(active=false)한 항목은 체크리스트에 나오지 않고 아래 '보관함'에 모인다. 순서 저장은 [사용 중 … , 보관 …] 순으로 통째로 보낸다.

const freqText = (i: ChecklistItem) =>
  i.frequency === 'daily' ? '매일' : i.frequency === 'weekly' ? `매주 ${WEEKDAYS[i.weekday ?? 0]}` : `매월 ${['첫', '둘째', '셋째', '넷째', '마지막'][(i.monthWeek ?? 1) - 1]} ${WEEKDAYS[i.weekday ?? 0]}`;

const json = (method: string, body: unknown) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const API = '/api/garden-checklist/items';

export default function ChecklistItemManager() {
  const [store, setStore] = useState<StoreId>('pangyo');
  const [shiftType, setShiftType] = useState<ShiftType>('open');
  const [shifts, setShifts] = useState<ChecklistShift[]>([]); // 그 지점의 조 — 직접 만든다(2026-12-11)
  const [items, setItems] = useState<ChecklistItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [sheetId, setSheetId] = useState<number | null>(null); // 「⋯」으로 연 항목 설정 시트
  const [adding, setAdding] = useState<{ section: string } | null>(null);
  const [renaming, setRenaming] = useState<number | null>(null);
  const [deleted, setDeleted] = useState<ChecklistItem | null>(null);
  const [manageStores, setManageStores] = useState<StoreId[]>([]);
  const [showArchive, setShowArchive] = useState(false);
  const [categories, setCategories] = useState<ChecklistCategory[]>([]);
  const [deadlines, setDeadlines] = useState<(string | null)[]>([]);
  const [openSuggestions, setOpenSuggestions] = useState<Map<number, number>>(new Map()); // 항목별 대기 중인 제안 수
  // 알림을 눌러 들어오면(?tab=suggestions) 제안함을 펼쳐 둔다
  const [inboxOpen] = useState(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('tab') === 'suggestions');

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
  const shiftName = shifts.find((s) => s.key === shiftType)?.name ?? '';

  const load = useCallback(async () => {
    const r = await fetch(`${API}?store=${store}`, { cache: 'no-store' }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok || !j || j.error) return setError(j?.error ?? '불러오지 못했습니다.');
    setError(null);
    setManageStores(j.manageStores ?? []);
    // 맡지 않은 지점을 물었으면 서버가 맡은 지점으로 바꿔 준다
    if (j.store !== store) return setStore(j.store);
    setCategories(j.categories ?? []);
    setDeadlines(j.deadlines ?? []);
    applyShifts(j.shifts ?? []);
    setItems(j.items);
  }, [store]);

  useEffect(() => {
    setItems(null);
    setDeleted(null);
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

  const add = async (body: Record<string, unknown>) => {
    const r = await fetch(API, json('POST', { store, shiftType, ...body })).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok) {
      setError(j?.error ?? '추가하지 못했습니다.');
      return false;
    }
    setAdding(null);
    return saveOrder(insertAtSectionEnd(shown, j.item as ChecklistItem));
  };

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
    return true;
  };

  const { dragId, over, handleProps } = useRowDrag((id: number, drop: DropTarget) => void saveOrder(moveItem(shown, id, drop)));
  // 묶음(카테고리)도 손잡이로 끌어서 옮긴다 — 대상은 data-group-index
  const groupDrag = useRowDrag((from: number, drop: DropTarget) => void saveOrder(moveSectionTo(shown, from, drop)), 'groupIndex');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-x-8 gap-y-2 border-b border-border [&_.fc-index-tab]:-mb-px">
        <UnderlineTabs<StoreId>
          ariaLabel="지점"
          items={STORES.filter((s) => manageStores.includes(s.id)).map((s) => ({ id: s.id, label: s.short }))}
          value={store}
          onSelect={setStore}
        />
      </div>
      {/* 둘째 줄(시안 B) — 조는 알약, 오른쪽에 상자 없는 작은 글자 버튼 */}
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
          }}
        />
        <button type="button" className="min-h-10 shrink-0 text-caption text-muted-foreground hover:text-foreground" onClick={() => setAdding({ section: '' })}>
          + 설정
        </button>
      </div>
      {error && <p className="ta-error text-body">{error}</p>}
      {/* 카테고리 · 체크 기한 · 제안함 — 상자 없이 글자 세 줄(시안 5) */}
      <div>
        {items !== null && shifts.length > 0 && (
          <ShiftManager
            shifts={shifts}
            onAdd={(name) => shiftCall('POST', { name })}
            onRename={(key, name) => shiftCall('PATCH', { key, name })}
            onReorder={(order) => shiftCall('PUT', { order })}
            onRemove={(key) => shiftCall('DELETE', { key })}
          />
        )}
        {items !== null && categories.length > 0 && (
          <CategoryManager
            categories={categories}
            onAdd={(name) => categoryCall('POST', { store, name })}
            onRename={(id, name) => categoryCall('PATCH', { id, name })}
            onRemove={(id) => categoryCall('DELETE', { id })}
          />
        )}
        {items !== null && deadlines.length === 7 && <DeadlineEditor deadlines={deadlines} onSave={saveDeadline} />}
        {manageStores.includes(store) && <SuggestionInbox store={store} defaultOpen={inboxOpen} onCounts={setOpenSuggestions} />}
      </div>
      {deleted && (
        <p className="text-body text-muted-foreground">
          &apos;{deleted.label}&apos; 업무를 삭제했습니다. 지난 기록은 남습니다.{' '}
          <button type="button" className="min-h-9 text-foreground underline" onClick={undoDelete}>
            되돌리기
          </button>
        </p>
      )}
      {adding?.section === '' && (
        <section className="ta-panel">
          <ItemForm sections={groups.map((g) => g.section)} onCancel={() => setAdding(null)} onSave={add} />
        </section>
      )}
      {items === null && !error && <p className="text-body text-muted-foreground">불러오는 중</p>}
      {items !== null && shown.length === 0 && adding === null && (
        <p className="text-body text-muted-foreground">
          {shiftName} 업무가 없습니다. [+ 설정]으로 만들면 그날부터 체크리스트에 {shiftName} 장이 생깁니다.
        </p>
      )}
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
              {categories.length > 1 && (
                <label className="flex items-center text-caption text-muted-foreground">
                  <select
                    aria-label={`${g.section} 카테고리의 탭`}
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
                  ⌄
                </label>
              )}
            </div>
            <button type="button" aria-label={`${g.section}에 업무 추가`} title="업무 추가" className="flex h-10 w-10 shrink-0 items-center justify-center text-title leading-none text-muted-foreground hover:text-foreground" onClick={() => setAdding({ section: g.section })}>
              +
            </button>
          </div>
          <ul className="mt-1">
            {g.items.map((item) => {
              const index = shown.findIndex((i) => i.id === item.id);
              const marker = over?.targetId === item.id && dragId !== item.id ? over.place : null;
              return (
                <li key={item.id} data-row-id={item.id} className={`relative py-2 ${dragId === item.id ? 'opacity-40' : ''}`}>
                  {marker && <span aria-hidden className={`absolute inset-x-0 h-0.5 bg-foreground ${marker === 'before' ? 'top-0' : 'bottom-0'}`} />}
                  {editing === item.id ? (
                    <ItemForm
                      item={item}
                      sections={groups.map((x) => x.section)}
                      onCancel={() => setEditing(null)}
                      onSave={async (body) => {
                        const ok = await patch(item.id, body);
                        if (ok) setEditing(null);
                        return ok;
                      }}
                    />
                  ) : (
                    <div className="flex items-center gap-x-3">
                      <button
                        type="button"
                        aria-label={`${item.label} 끌어서 옮기기`}
                        title="끌어서 옮기기"
                        className="flex h-10 w-8 shrink-0 cursor-grab touch-none select-none items-center justify-center text-title text-muted-foreground active:cursor-grabbing"
                        {...handleProps(item.id)}
                      >
                        ≡
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className="text-body">
                          {item.label}
                          {item.origin === 'proposal' && <span className="ml-2 text-caption text-amber-600">제안</span>}
                          {openSuggestions.has(item.id) && <span className="ml-2 text-caption text-amber-600">새 의견 {openSuggestions.get(item.id)}</span>}
                        </p>
                        <p className="text-caption text-muted-foreground">
                          {freqText(item)}
                          {item.photoRequired && ' · 사진'}
                          {item.detail && ` · ${item.detail}`}
                        </p>
                      </div>
                      <button type="button" aria-label={`${item.label} 설정`} title="설정" className="flex h-10 w-10 shrink-0 items-center justify-center text-title leading-none text-muted-foreground hover:text-foreground" onClick={() => setSheetId(item.id)}>
                        ⋯
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {adding?.section === g.section && adding.section !== '' && (
            <div className="mt-3">
              <ItemForm defaultSection={g.section} sections={groups.map((x) => x.section)} onCancel={() => setAdding(null)} onSave={add} />
            </div>
          )}
        </section>
      ))}
      {archived.length > 0 && (
        <section className="ta-panel">
          <button type="button" className="flex min-h-9 w-full items-center justify-between text-body" aria-expanded={showArchive} onClick={() => setShowArchive((v) => !v)}>
            <span className="font-medium">보관함 {archived.length}</span>
            <span className="text-muted-foreground">{showArchive ? '접기' : '펼치기'}</span>
          </button>
          {showArchive && (
            <ul className="mt-2 divide-y divide-border">
              {archived.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2">
                  <div className="min-w-[10rem] flex-1 text-muted-foreground">
                    <p className="text-body">{item.label}</p>
                    <p className="text-caption">
                      {item.section} · {freqText(item)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <button type="button" className="ta-btn" onClick={() => restore(item)}>
                      꺼내기
                    </button>
                    <button type="button" className="ta-btn" onClick={() => remove(item)}>
                      삭제
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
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
