'use client';

import { useCallback, useEffect, useState } from 'react';
import { categoryOf, groupBySection } from '@/lib/checklist/logic';
import { insertAtSectionEnd, moveItem, moveSection, renameSection, renumber, type DropTarget } from '@/lib/checklist/ordering';
import { SHIFT_LABEL, SHIFT_TYPES, type ChecklistCategory, type ChecklistItem, type ShiftType } from '@/lib/checklist/types';
import { STORES, type StoreId } from '@/lib/types';
import CategoryManager from './CategoryManager';
import DeadlineEditor from './DeadlineEditor';
import ItemForm, { WEEKDAYS } from './ItemForm';
import SuggestionInbox from './SuggestionInbox';
import UnderlineTabs from './UnderlineTabs';
import { useRowDrag } from './useRowDrag';

// 항목 관리 — 추가·삭제·끌어서 순서 바꾸기·구역 이동·사진 필수·보관/꺼내기. 저장은 바꿀 때마다 바로.
// 지점 버튼은 내가 관리하는 지점만(운영진은 전 지점, 관리 담당은 지정된 지점 — 2026-12-04).
// 보관(active=false)한 항목은 체크리스트에 나오지 않고 아래 '보관함'에 모인다. 순서 저장은 [사용 중 … , 보관 …] 순으로 통째로 보낸다.

const freqText = (i: ChecklistItem) =>
  i.frequency === 'daily' ? '매일' : i.frequency === 'weekly' ? `매주 ${WEEKDAYS[i.weekday ?? 0]}` : `매월 첫 ${WEEKDAYS[i.weekday ?? 0]}`;

const json = (method: string, body: unknown) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const API = '/api/garden-checklist/items';

export default function ChecklistItemManager() {
  const [store, setStore] = useState<StoreId>('pangyo');
  const [shiftType, setShiftType] = useState<ShiftType>('open');
  const [items, setItems] = useState<ChecklistItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-x-8 gap-y-2 border-b border-border [&_.fc-index-tab]:-mb-px">
        <UnderlineTabs<StoreId>
          ariaLabel="지점"
          items={STORES.filter((s) => manageStores.includes(s.id)).map((s) => ({ id: s.id, label: s.short }))}
          value={store}
          onSelect={setStore}
        />
        <UnderlineTabs<ShiftType>
          ariaLabel="조"
          items={SHIFT_TYPES.map((id) => ({ id, label: SHIFT_LABEL[id] }))}
          value={shiftType}
          onSelect={(id) => {
            setShiftType(id);
            setEditing(null);
            setAdding(null);
            setRenaming(null);
          }}
        />
        <button type="button" className="ta-btn mb-2 ml-auto" onClick={() => setAdding({ section: '' })}>
          + 새 구역
        </button>
      </div>
      {error && <p className="ta-error text-body">{error}</p>}
      {/* 카테고리 · 체크 기한 · 제안함 — 상자 없이 글자 세 줄(시안 5) */}
      <div>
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
          &apos;{deleted.label}&apos; 항목을 삭제했습니다. 지난 기록은 남습니다.{' '}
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
          {SHIFT_LABEL[shiftType]} 항목이 없습니다. [+ 새 구역]으로 만들면 그날부터 체크리스트에 {SHIFT_LABEL[shiftType]} 장이 생깁니다.
        </p>
      )}
      {groups.map((g, groupIndex) => (
        <section key={`${groupIndex}-${g.section}`} className="ta-panel">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {renaming === groupIndex ? (
              <form
                className="flex min-w-0 flex-1 gap-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const name = String(new FormData(e.currentTarget).get('name') ?? '').trim();
                  if (!name) return setError('구역 이름을 적어주세요.');
                  if (name === g.section || (await saveOrder(renameSection(shown, groupIndex, name)))) setRenaming(null);
                }}
              >
                <input name="name" aria-label="구역 이름" className="ta-input min-w-0 flex-1" defaultValue={g.section} maxLength={120} autoFocus />
                <button type="submit" className="ta-btn">저장</button>
                <button type="button" className="ta-btn" onClick={() => setRenaming(null)}>취소</button>
              </form>
            ) : (
              <>
                <h3 className="text-body font-medium">{g.section}</h3>
                <div className="flex flex-wrap gap-1">
                  {categories.length > 0 && (
                    <select
                      aria-label={`${g.section} 구역 카테고리`}
                      className="ta-input w-[110px]"
                      value={categoryOf(g.items[0], categories) ?? ''}
                      onChange={(e) => categoryCall('PUT', { store, shiftType, section: g.section, categoryId: Number(e.target.value) })}
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  )}
                  <button type="button" className="ta-btn px-3" aria-label={`${g.section} 구역 위로`} disabled={groupIndex === 0} onClick={() => saveOrder(moveSection(shown, groupIndex, -1))}>↑</button>
                  <button type="button" className="ta-btn px-3" aria-label={`${g.section} 구역 아래로`} disabled={groupIndex === groups.length - 1} onClick={() => saveOrder(moveSection(shown, groupIndex, 1))}>↓</button>
                  <button type="button" className="ta-btn" onClick={() => setRenaming(groupIndex)}>이름</button>
                  <button type="button" className="ta-btn" onClick={() => setAdding({ section: g.section })}>+ 항목</button>
                </div>
              </>
            )}
          </div>
          <ul className="mt-2 divide-y divide-border">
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
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                      <button
                        type="button"
                        aria-label={`${item.label} 끌어서 옮기기`}
                        title="끌어서 옮기기"
                        className="flex h-10 w-8 shrink-0 cursor-grab touch-none select-none items-center justify-center text-title text-muted-foreground active:cursor-grabbing"
                        {...handleProps(item.id)}
                      >
                        ≡
                      </button>
                      <div className="min-w-[10rem] flex-1">
                        <p className="text-body">
                          {item.label}
                          {item.origin === 'proposal' && <span className="ml-2 text-caption text-amber-600">제안</span>}
                          {openSuggestions.has(item.id) && <span className="ml-2 text-caption text-amber-600">새 제안 {openSuggestions.get(item.id)}</span>}
                        </p>
                        <p className="text-caption text-muted-foreground">
                          {freqText(item)}
                          {item.detail && ` · ${item.detail}`}
                        </p>
                      </div>
                      <label className="flex min-h-9 items-center gap-2 text-body">
                        <input type="checkbox" checked={item.photoRequired} onChange={(e) => patch(item.id, { photoRequired: e.target.checked })} />
                        사진 필수
                      </label>
                      <div className="flex flex-wrap gap-1">
                        <button type="button" className="ta-btn px-3" aria-label={`${item.label} 위로`} disabled={index === 0} onClick={() => saveOrder(moveItem(shown, item.id, { targetId: shown[index - 1].id, place: 'before' }))}>
                          ↑
                        </button>
                        <button type="button" className="ta-btn px-3" aria-label={`${item.label} 아래로`} disabled={index === shown.length - 1} onClick={() => saveOrder(moveItem(shown, item.id, { targetId: shown[index + 1].id, place: 'after' }))}>
                          ↓
                        </button>
                        <button type="button" className="ta-btn" onClick={() => setEditing(item.id)}>
                          수정
                        </button>
                        <button type="button" className="ta-btn" onClick={() => archive(item)} title="체크리스트에서 빼고 보관함에 둡니다">
                          보관
                        </button>
                        <button type="button" className="ta-btn" onClick={() => remove(item)}>
                          삭제
                        </button>
                      </div>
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
    </div>
  );
}
