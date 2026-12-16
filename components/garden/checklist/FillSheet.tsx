'use client';

import { useEffect, useMemo, useState } from 'react';
import { draftKey, MAX_DRAFTS, parsePaste, splitDuplicates, type DraftSource, type ItemDraft } from '@/lib/checklist/drafts';
import type { ChecklistItem, ShiftType } from '@/lib/checklist/types';
import type { StoreId } from '@/lib/types';
import { CloseButton } from '@/components/nav/CloseLink';
import CheckDot from './CheckDot';
import { freqText } from './freqText';
import PillTabs from './PillTabs';

// 업무 여러 개 넣기(2026-12-15) — 예전 목록 · 다른 조에서 골라 담거나, 여러 줄을 붙여넣는다. 있던 업무는 바뀌지 않는다.

type Mode = 'pick' | 'paste';
const PLACEHOLDER = `# 커피 세팅
07:30 호퍼 체결 및 원두 배치
그라인더 개시
  첫 샷 두 번은 버리기
호퍼 세척 (매주 수)
바닥 물걸레 (사진)`;

export default function FillSheet({
  store,
  shiftType,
  shiftName,
  existing,
  onSave,
  onClose,
}: {
  store: StoreId;
  shiftType: ShiftType;
  shiftName: string;
  existing: ChecklistItem[]; // 이 조의 업무(보관 포함) — 이미 있는 것은 고를 수 없다
  onSave: (items: ItemDraft[]) => Promise<boolean>;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<Mode>('pick');
  const [sources, setSources] = useState<DraftSource[] | null>(null);
  const [sourceId, setSourceId] = useState<string>('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let live = true;
    fetch('/api/garden-checklist/items/sources', { cache: 'no-store' })
      .then(async (r) => {
        const j = await r.json().catch(() => null);
        if (!r.ok || !j) throw new Error(j?.error ?? '목록을 불러오지 못했습니다.');
        if (!live) return;
        const list = (j.sources as DraftSource[]).filter((s) => s.archived || s.store !== store || s.shiftType !== shiftType);
        setSources(list);
        // 같은 지점 · 같은 조의 예전 목록부터, 없으면 이름이 같은 다른 목록
        setSourceId((list.find((s) => s.store === store && s.shiftType === shiftType) ?? list.find((s) => s.store === store) ?? list[0])?.id ?? '');
      })
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [store, shiftType]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !text && onClose(); // 적던 글이 있으면 Esc 로 닫지 않는다
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, text]);

  const source = sources?.find((s) => s.id === sourceId) ?? null;
  const have = useMemo(() => new Set(existing.map(draftKey)), [existing]);
  const groups = useMemo(() => {
    const m = new Map<string, ItemDraft[]>();
    for (const d of source?.drafts ?? []) m.set(d.section, [...(m.get(d.section) ?? []), d]);
    return Array.from(m, ([section, drafts]) => ({ section, drafts }));
  }, [source]);
  const pasted = useMemo(() => parsePaste(text, ''), [text]);
  const pasteSplit = useMemo(() => splitDuplicates(existing, pasted.drafts), [existing, pasted]);
  const chosen = mode === 'pick' ? (source?.drafts ?? []).filter((d) => picked.has(draftKey(d))) : pasteSplit.fresh;
  const tooMany = chosen.length > MAX_DRAFTS;

  const toggle = (keys: string[]) =>
    setPicked((cur) => {
      const next = new Set(cur);
      const all = keys.every((k) => next.has(k));
      keys.forEach((k) => (all ? next.delete(k) : next.add(k)));
      return next;
    });

  const save = async () => {
    setSaving(true);
    if (await onSave(chosen)) onClose();
    else setSaving(false);
  };

  const line = (d: ItemDraft) => (
    <span className="min-w-0 flex-1">
      <span className="block text-body">{d.label}</span>
      <span className="block text-caption text-muted-foreground">
        {[d.dueTime, freqText(d), d.photoRequired && '사진'].filter(Boolean).join(' · ')}
      </span>
      {d.detail && <span className="block whitespace-pre-line text-caption text-muted-foreground">{d.detail}</span>}
    </span>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={`${shiftName}에 업무 여러 개 넣기`}>
      <button type="button" aria-label="닫기" className="absolute inset-0 bg-black/30" onClick={() => !text && onClose()} />
      <div className="relative flex max-h-[90dvh] w-full max-w-[640px] flex-col rounded-t-sheet bg-background px-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3 shadow-float sm:mb-6 sm:rounded-sheet short:mb-0 short:max-h-[calc(100dvh-8px)] short:rounded-b-none short:sm:mb-2 short:sm:max-h-[calc(100dvh-16px)] short:sm:rounded-sheet short:pb-2 short:pt-1 short:sm:pb-3 tablet:max-w-[1040px]">
        <div aria-hidden className="mx-auto mb-4 h-1 w-9 shrink-0 rounded-full bg-border short:hidden" />
        <div className="flex shrink-0 items-center justify-between">
          <h3 className="text-title">{shiftName}에 여러 개 넣기</h3>
          <span className="-mr-3">
            <CloseButton onClick={onClose} label="닫기" />
          </span>
        </div>
        <div className="mt-3 shrink-0 short:mt-0">
          <PillTabs<Mode>
            ariaLabel="넣는 방법"
            items={[
              { id: 'pick', label: '목록에서 고르기' },
              { id: 'paste', label: '붙여넣기' },
            ]}
            value={mode}
            onSelect={setMode}
          />
        </div>

        <div className="mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {mode === 'pick' ? (
            <>
              {sources === null && !error && <p className="py-3 text-body text-muted-foreground">불러오는 중</p>}
              {sources !== null && (
                <select
                  aria-label="가져올 목록"
                  className="ta-input w-full"
                  value={sourceId}
                  onChange={(e) => {
                    setSourceId(e.target.value);
                    setPicked(new Set());
                  }}
                >
                  {sources.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label} ({s.drafts.length})
                    </option>
                  ))}
                </select>
              )}
              {groups.map((g) => {
                const free = g.drafts.map(draftKey).filter((k) => !have.has(k));
                return (
                  <section key={g.section} className="pt-5">
                    <div className="flex items-center justify-between border-b border-foreground">
                      <h4 className="text-body">{g.section}</h4>
                      <button type="button" className="min-h-10 text-caption text-muted-foreground hover:text-foreground disabled:opacity-40" disabled={free.length === 0} onClick={() => toggle(free)}>
                        {free.length > 0 && free.every((k) => picked.has(k)) ? '모두 빼기' : '모두 고르기'}
                      </button>
                    </div>
                    <ul className="mt-1">
                      {g.drafts.map((d) => {
                        const k = draftKey(d);
                        const taken = have.has(k);
                        return (
                          <li key={k}>
                            <button type="button" role="checkbox" aria-checked={picked.has(k)} disabled={taken} className="flex min-h-12 w-full items-start gap-3 py-2 text-left disabled:opacity-40" onClick={() => toggle([k])}>
                              <CheckDot on={picked.has(k)} className="mt-0.5" />
                              {line(d)}
                              {taken && <span className="shrink-0 pt-1 text-caption text-muted-foreground">이미 있음</span>}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })}
            </>
          ) : (
            <>
              <textarea
                aria-label="붙여넣을 업무"
                className="min-h-44 w-full resize-y short:min-h-20 border-b border-border bg-transparent py-2 text-body outline-none placeholder:text-muted-foreground/60 focus:border-foreground"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={PLACEHOLDER}
              />
              <p className="mt-2 text-caption text-muted-foreground"># 은 카테고리, 들여쓴 줄은 윗 업무의 하는 방법입니다</p>
              {pasted.problems.length > 0 && (
                <ul className="mt-3 space-y-1">
                  {pasted.problems.map((p) => (
                    <li key={p.line} className="text-caption ta-tone-warn">
                      {p.line}번째 줄: {p.text}
                    </li>
                  ))}
                </ul>
              )}
              {pasteSplit.duplicates.length > 0 && <p className="mt-3 text-caption text-muted-foreground">이미 있어 건너뜀: {pasteSplit.duplicates.map((d) => d.label).join(', ')}</p>}
              <ul className="mt-3">
                {pasteSplit.fresh.map((d, n) => (
                  <li key={draftKey(d)} className="flex items-start gap-3 py-2">
                    {line(d)}
                    <span className="max-w-[9rem] shrink-0 truncate pt-1 text-caption text-muted-foreground">{n === 0 || pasteSplit.fresh[n - 1].section !== d.section ? d.section : ''}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        {error && <p className="ta-error mt-3 text-body">{error}</p>}
        {tooMany && <p className="mt-3 text-caption ta-tone-warn">한 번에 {MAX_DRAFTS}개까지 넣을 수 있습니다</p>}
        {/* 버튼은 업무 시트와 같은 모양(2026-12-16) — 넓은 알약, 닫기는 오른쪽 위 × */}
        <button type="button" className="ta-btn-primary mt-4 h-12 w-full shrink-0 short:mt-2 short:h-11" disabled={saving || chosen.length === 0 || tooMany} onClick={() => void save()}>
          {saving ? '넣는 중' : chosen.length ? `${chosen.length}개 넣기` : '넣기'}
        </button>
      </div>
    </div>
  );
}
