'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import SegmentControl from '@/components/nav/SegmentControl';
import { usePending } from '@/components/garden/people/usePending';
import Dock from '@/components/ui/Dock';
import { addDays, fmtMd, kstToday } from '@/lib/teaching/kst';
import { effectiveActual, fmtSegment } from '@/lib/schedule/time';
import { warningsByCell, weekWarnings } from '@/lib/schedule/warnings';
import { LEAVE_LABEL } from '@/lib/schedule/types';
import { STORES, type StoreId } from '@/lib/types';
import type { Segment, ShiftKind, ShiftPreset, Staff, WeekData } from '@/lib/schedule/types';
import WeekGrid from './WeekGrid';
import WeekPicker from './WeekPicker';
import ShiftEditor, { type CellTarget } from './ShiftEditor';
import PresetEditor from './PresetEditor';
import HourlyStrip from './HourlyStrip';
import ShareLinkPanel from './ShareLinkPanel';
import TemplateMenu from './TemplateMenu';
import LeaveExpiryNotice from './LeaveExpiryNotice';
import PatternMenu from './PatternMenu';
import ScanImport from './ScanImport';
import ExportMenu from './ExportMenu';
import BoardMenu, { MENU_ITEM, MenuLabel } from './BoardMenu';
import SwapRequests from './SwapRequests';
import CrewPlanner from '@/components/garden/checklist/CrewPlanner';
import { CREW_ASSIGNMENT } from '@/lib/checklist/logic';

// 스케줄 화면의 상태·저장 흐름만 담당한다. 표·편집기·보조 패널은 각 컴포넌트.
const post = (path: string, method: string, body: unknown) =>
  fetch(`/api/garden-schedule${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

// 시트 반영 시각 — 오늘이면 「오늘 06:00」, 아니면 「12/28 06:00」
const fmtSync = (iso: string) => {
  const d = new Date(iso);
  const day = d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
  return `${day === kstToday() ? '오늘' : fmtMd(day)} ${d.toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false })}`;
};
const HINT = 'block text-caption text-muted-foreground';

// 지점(제목 오른쪽 위 드롭다운)과 주는 페이지가 정한다 — 월 보기에서 고른 주로 넘어오고, 다녀와도 보던 주가 남는다.
// 화면 짜임(2026-12-29 대표 선택 · 화면 다시 짜기 2안): 괘선 위에는 「언제를 볼지」만(주 고르기 + aside = 일 · 주 · 월),
// 괘선 아래 상태 줄에 「계획 · 실제」 · 배포 상태 · 시트 반영 · 「⋯」(내보내기 · 앱에서 직접 채우기 · 배포 취소).
// 계획은 지점별 구글 시트가 기준이라(lib/schedule/sheet-sync) 앱에서 채우는 기능은 메뉴 안으로 물렸다.
export default function ScheduleBoard({ store, weekStart, onWeek: setWeekStart, aside }: { store: StoreId; weekStart: string; onWeek: (week: string) => void; aside?: ReactNode }) {
  const [view, setView] = useState<ShiftKind>('plan');
  const [week, setWeek] = useState<WeekData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<CellTarget | null>(null);
  const [noteDate, setNoteDate] = useState<string | null>(null);
  const [noteText, setNoteText] = useState('');
  const [addedIds, setAddedIds] = useState<number[]>([]);
  const [copyConflict, setCopyConflict] = useState<number | null>(null);
  const [copyDay, setCopyDay] = useState<string | null>(null); // 표 머리에서 복사해 둔 날
  const [editingPresets, setEditingPresets] = useState(false); // 근무 파트 편집 창
  const [showWarnings, setShowWarnings] = useState(false); // 경고 목록 펼침
  // 교대 요청 — 처리할 게 있으면 펼쳐 둔다. 마지막 건을 처리해도 결과가 보이게 저절로 접지는 않는다
  const swaps = usePending()?.swaps ?? 0;
  const [swapsOpen, setSwapsOpen] = useState(false);
  useEffect(() => {
    if (swaps > 0) setSwapsOpen(true);
  }, [swaps]);

  const load = useCallback(async () => {
    const r = await fetch(`/api/garden-schedule?store=${store}&week=${weekStart}`, { cache: 'no-store' });
    const j = await r.json().catch(() => ({ error: '불러오지 못했습니다.' }));
    if (!r.ok || j.error) return setError(j.error ?? '불러오지 못했습니다.');
    setError(null);
    setWeek(j);
  }, [store, weekStart]);

  useEffect(() => {
    setAddedIds([]);
    setCopyConflict(null);
    setCopyDay(null);
    setNotice(null);
    load();
  }, [load]);

  // Esc 로 복사 취소
  useEffect(() => {
    if (!copyDay) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setCopyDay(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [copyDay]);

  const planShifts = useMemo(() => (week?.shifts ?? []).filter((s) => s.kind === 'plan'), [week]);
  const actualShifts = useMemo(() => {
    if (!week) return [];
    return effectiveActual(week.shifts, (s) => week.publishedStores.includes(s.store));
  }, [week]);
  const shown = view === 'plan' ? planShifts : actualShifts;
  // 시간대별 인원(실제 보기) — 기록이 없는 칸은 계획대로 근무한 것으로 그린다. 배포 전인 주도 계획을 보여 준다(근무시간 집계와 달리 화면 표시만, 2026-12-29).
  const stripActual = useMemo(() => (week ? effectiveActual(week.shifts, () => true) : []), [week]);
  const editor = !!week?.editor;
  const hasSheet = week?.shifts.some((s) => s.source === 'sheet' && s.store === store);
  const onlyActual = view === 'plan' && !planShifts.some((s) => s.store === store) && week?.shifts.some((s) => s.kind === 'actual' && s.store === store);

  const rows: Staff[] = useMemo(() => {
    if (!week) return [];
    const onDuty = new Set([...planShifts, ...actualShifts].filter((s) => s.store === store).map((s) => s.staffId));
    return week.staff.filter((p) => onDuty.has(p.id) || addedIds.includes(p.id) || (editor && p.active && p.stores.includes(store)));
  }, [week, planShifts, actualShifts, store, addedIds, editor]);
  const addable = week ? week.staff.filter((p) => p.active && !rows.some((r) => r.id === p.id)) : [];
  const nameOf = (id: number) => week?.staff.find((s) => s.id === id)?.name ?? String(id);

  // 충돌 경고 — 운영진 계획 보기에서만. 전 지점 계획을 넣어 두 지점 겹침·주 합계를 본다. 막지 않고 표시만.
  const warnings = useMemo(
    () => (editor && view === 'plan' && week ? weekWarnings({ shifts: planShifts, days: week.days, leaves: week.leaves, streakBefore: week.streakBefore }) : []),
    [editor, view, week, planShifts],
  );
  const cellMarks = useMemo(() => {
    const m = new Map<string, { warnings: string[]; leave?: string }>();
    if (!editor || view !== 'plan' || !week) return m;
    for (const [k, w] of Array.from(warningsByCell(warnings))) m.set(k, { warnings: w });
    for (const l of week.leaves) {
      const k = `${l.staffId}|${l.date}`;
      m.set(k, { warnings: m.get(k)?.warnings ?? [], leave: l.pending ? `${LEAVE_LABEL[l.type]} 신청` : LEAVE_LABEL[l.type] });
    }
    return m;
  }, [editor, view, week, warnings]);
  const weekWarn = useMemo(() => new Map(warnings.filter((w) => !w.date).map((w) => [w.staffId, w.text])), [warnings]);
  const warnLine = (w: (typeof warnings)[number]) => `${nameOf(w.staffId)} ${w.date ? fmtMd(w.date) + ' ' : ''}${w.text}`;
  // 직원 확인 — 이번 배포 기준. 이 주 이 지점에 근무가 있는 사람이 대상
  const ackTargets = week ? week.staff.filter((p) => planShifts.some((s) => s.store === store && s.staffId === p.id)) : [];
  const unacked = ackTargets.filter((p) => !week!.acked.includes(p.id));

  const openCell = (p: Staff, date: string) => {
    const mine = week!.shifts.filter((s) => s.staffId === p.id && s.date === date && s.store === store);
    const plan = mine.filter((s) => s.kind === 'plan');
    const actual = mine.filter((s) => s.kind === 'actual');
    const seg = (l: typeof mine): Segment[] => l.filter((s) => s.start != null && s.end != null).map((s) => ({ start: s.start!, end: s.end! }));
    const current = view === 'plan' ? plan : actual.length ? actual : plan;
    setEditing({
      staffId: p.id,
      name: p.name,
      date,
      kind: view,
      segments: seg(current),
      isOff: actual.some((s) => s.isOff),
      hasActualRow: actual.length > 0,
      planLabel: seg(plan).map(fmtSegment).join(', '),
    });
  };

  const saveCell = async (segments: Segment[], off: boolean) => {
    const t = editing!;
    const r = await post('/cell', 'PUT', { store, date: t.date, staffId: t.staffId, kind: t.kind, segments, off });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return (j.error as string) ?? '저장하지 못했습니다.';
    await load();
    return null;
  };

  const publish = async (on: boolean) => {
    if (on && warnings.length && !window.confirm(`경고 ${warnings.length}건이 있습니다.\n${warnings.slice(0, 6).map(warnLine).join('\n')}${warnings.length > 6 ? '\n…' : ''}\n\n그래도 배포할까요?`)) return;
    const r = await post('/publish', 'POST', { store, weekStart, publish: on });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setError(j.error ?? '배포하지 못했습니다.');
    setNotice(on ? '배포했습니다. 직원 화면과 링크에 바로 보입니다.' : '배포를 취소했습니다. 직원에게 보이지 않습니다.');
    load();
  };

  const copyPrev = async (overwrite = false) => {
    const r = await post('/copy', 'POST', { store, weekStart, overwrite });
    const j = await r.json().catch(() => ({}));
    if (r.status === 409) return setCopyConflict(j.existing ?? 0);
    setCopyConflict(null);
    if (!r.ok) return setError(j.error ?? '복사하지 못했습니다.');
    setError(null);
    setView('plan');
    setNotice(`지난주 ${j.from === 'actual' ? '실제 근무' : '계획'} ${j.copied}건을 복사했습니다.`);
    load();
  };

  // 하루 복사 → 다른 날 붙여넣기. 붙여넣는 날에 기록이 있으면 한 번 묻고 덮어쓴다. 복사 상태는 유지해 여러 날에 이어 붙일 수 있다.
  const pasteDay = async (to: string, overwrite = false) => {
    if (!copyDay) return;
    const r = await post('/copy-day', 'POST', { store, from: copyDay, to, kind: view, overwrite });
    const j = await r.json().catch(() => ({}));
    if (r.status === 409) {
      if (window.confirm(`${fmtMd(to)}에 이미 ${j.existing}건이 있습니다. ${fmtMd(copyDay)} 근무로 덮어쓸까요?`)) return pasteDay(to, true);
      return;
    }
    if (!r.ok) return setError(j.error ?? '붙여넣지 못했습니다.');
    setError(null);
    setNotice(`${fmtMd(copyDay)} 근무 ${j.people}명을 ${fmtMd(to)}에 붙여넣었습니다. 다른 날에도 붙여넣을 수 있고, 끝나면 취소를 누르세요.`);
    load();
  };

  // 근무 파트 저장 — 지점별 목록 교체 후 주 데이터를 다시 읽어 칸 편집기의 버튼을 갱신한다
  const savePresets = async (presets: ShiftPreset[]) => {
    const r = await post('/presets', 'PUT', { store, presets });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return (j.error as string) ?? '저장하지 못했습니다.';
    await load();
    return null;
  };

  const saveNote = async () => {
    const r = await post('/notes', 'PUT', { store, date: noteDate, note: noteText });
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      return setError(j.error ?? '저장하지 못했습니다.');
    }
    setNoteDate(null);
    load();
  };

  // 내보내기 — 운영진은 「⋯」 메뉴 줄로, 직원은 상태 줄 오른쪽 글자 링크로(예전 그대로)
  const exportMenu = (itemClass?: string) =>
    week && (
      <ExportMenu
        title={`가든서비스 ${STORES.find((s) => s.id === store)?.label ?? ''} 근무표 ${fmtMd(weekStart)}~${fmtMd(addDays(weekStart, 6))}${view === 'actual' ? ' (실제)' : ''}`}
        days={week.days}
        rows={rows.filter((p) => shown.some((s) => s.store === store && s.staffId === p.id))}
        shifts={shown}
        store={store}
        printHref={`/garden/schedule/print?store=${store}&week=${weekStart}`}
        itemClass={itemClass}
      />
    );

  return (
    <div className="space-y-12">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <WeekPicker week={weekStart} onChange={setWeekStart} />
        {aside && <div className="sm:ml-auto">{aside}</div>}
      </div>
      {/* 2026-12-12 디자인 시스템 v2(D7): 화면의 주 행동(배포 · 다시 배포)은 하단 고정 알약 */}
      {editor && week && (!week.published || week.unpublishedChanges > 0) && (
        <Dock>
          <button type="button" className="ta-fab" onClick={() => publish(true)}>{week.published ? '다시 배포' : '배포'}</button>
        </Dock>
      )}

      <section className="ta-panel space-y-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-muted-foreground">
          {editor && <SegmentControl ariaLabel="계획/실제" items={[{ id: 'plan', label: '계획' }, { id: 'actual', label: '실제' }]} value={view} onSelect={(id) => setView(id as ShiftKind)} />}
          {week && view === 'plan' && (
            <span className={week.published ? 'ta-tone-ok' : 'ta-tone-warn'}>{week.published ? '배포됨' : editor ? '작성 중 · 직원에게 안 보임' : '배포 전'}</span>
          )}
          {week?.sheet && view === 'plan' && (
            <>
              <span className={week.sheet.ok ? undefined : 'ta-tone-warn'}>{!week.sheet.ranAt ? '시트 반영 전' : `시트 반영 ${week.sheet.ok ? '' : '실패 '}${fmtSync(week.sheet.ranAt)}`}</span>
              <a href={week.sheet.url} target="_blank" rel="noreferrer" className="text-foreground no-underline hover:underline">시트 열기 ›</a>
            </>
          )}
          {week && editor && view === 'plan' && week.published && week.unpublishedChanges > 0 && (
            <span className="ta-tone-warn">배포 후 고친 칸 {week.unpublishedChanges} · 다시 배포해야 직원에게 보입니다</span>
          )}
          {week && editor && view === 'plan' && week.published && ackTargets.length > 0 && (
            <span>
              직원 확인 {ackTargets.length - unacked.length}/{ackTargets.length}
              {unacked.length > 0 && unacked.length < ackTargets.length && <span className="text-muted-foreground"> · 미확인 {unacked.map((p) => p.name).join(', ')}</span>}
            </span>
          )}
          {warnings.length > 0 && (
            <button type="button" className="ta-tone-warn" onClick={() => setShowWarnings(!showWarnings)}>경고 {warnings.length}건 {showWarnings ? '접기' : '›'}</button>
          )}
          {hasSheet && <span>시트 이관 기록 포함</span>}
          {view === 'actual' && <span>달라진 칸만 고치면 됩니다. 기록이 없는 칸은 계획대로 근무한 것으로 봅니다.</span>}
          {notice && <span className="text-foreground">{notice}</span>}
          {copyConflict != null && (
            <button type="button" className="ta-tone-bad" onClick={() => copyPrev(true)}>이번 주 계획 {copyConflict}건을 지우고 덮어쓰기 ›</button>
          )}
          {onlyActual && <button type="button" className="text-foreground" onClick={() => setView('actual')}>이 주는 실제 기록만 있습니다. 실제 보기 ›</button>}
          {week && (
            <span className="ml-auto">
              {editor ? (
                <BoardMenu>
                  {(close) => {
                    const applied = (n: string) => {
                      close();
                      setNotice(n);
                      setView('plan');
                      load();
                    };
                    return (
                      <>
                        {exportMenu(MENU_ITEM)}
                        <MenuLabel>{week.sheet ? '앱에서 직접 채우기 · 다음 시트 반영 때 덮입니다' : '계획 채우기'}</MenuLabel>
                        <button type="button" className={MENU_ITEM} onClick={() => { close(); copyPrev(); }}>
                          지난주 복사
                          <small className={HINT}>지난주 근무를 이 주 계획으로</small>
                        </button>
                        <TemplateMenu store={store} weekStart={weekStart} hasPlan={planShifts.some((s) => s.store === store)} onApplied={applied} onSaved={setNotice} triggerClass={MENU_ITEM} hint="저장해 둔 주 불러오기 · 이 주 저장" />
                        <PatternMenu store={store} weekStart={weekStart} staff={week.staff} presets={week.presets} onApplied={applied} triggerClass={MENU_ITEM} hint="사람별 요일 기본 근무로 빈 칸 채우기" />
                        <ScanImport store={store} weekStart={weekStart} days={week.days} staff={week.staff} planShifts={planShifts} onApplied={applied} triggerClass={MENU_ITEM} hint="근무표 사진을 읽어 계획에 넣기" />
                        {week.published && (
                          <button type="button" className={`${MENU_ITEM} mt-2`} onClick={() => { close(); publish(false); }}>
                            배포 취소
                            <small className={HINT}>직원 화면에서 이 주 계획을 내립니다</small>
                          </button>
                        )}
                      </>
                    );
                  }}
                </BoardMenu>
              ) : (
                exportMenu()
              )}
            </span>
          )}
        </div>
        {editor && week && <LeaveExpiryNotice staff={week.staff} today={kstToday()} />}
        {error && <p className="m-0 text-body ta-tone-bad">{error}</p>}
        {showWarnings && warnings.length > 0 && (
          <ul className="m-0 list-none space-y-1 rounded-md bg-tone-warn/40 px-4 py-3 text-caption">
            {warnings.map((w, i) => <li key={i}>{warnLine(w)}</li>)}
          </ul>
        )}
        {week && (
          <HourlyStrip days={week.days} shifts={(view === 'actual' ? stripActual : shown).filter((s) => s.store === store)} planShifts={view === 'actual' ? planShifts.filter((s) => s.store === store) : undefined} staff={week.staff} roles={week.roles} store={store} onStaffChanged={editor ? load : undefined} leadWarn={editor && view === 'plan'} />
        )}
        {week ? (
          <WeekGrid
            week={week}
            rows={rows}
            shifts={shown}
            planShifts={planShifts}
            showPlanDiff={view === 'actual'}
            onCell={editor ? openCell : undefined}
            onNote={(d) => {
              setNoteDate(d);
              setNoteText(week.notes[d] ?? '');
            }}
            copyDay={editor ? copyDay : null}
            onCopyDay={editor ? setCopyDay : undefined}
            onPasteDay={editor ? (d) => pasteDay(d) : undefined}
            cellMarks={cellMarks}
            weekWarn={weekWarn}
            onPrevWeek={() => setWeekStart(addDays(weekStart, -7))}
            onNextWeek={() => setWeekStart(addDays(weekStart, 7))}
          />
        ) : (
          !error && <p className="m-0 text-body text-muted-foreground">불러오는 중…</p>
        )}
        {editor && addable.length > 0 && (
          <select
            aria-label="근무자 추가"
            className="ta-input w-[180px]"
            value=""
            onChange={(e) => e.target.value && setAddedIds([...addedIds, Number(e.target.value)])}
          >
            <option value="">+ 다른 근무자 추가</option>
            {addable.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
      </section>

      {editor && week && (
        <div className="space-y-6">
          {CREW_ASSIGNMENT && <CrewPlanner store={store} days={week.days} />}
          <details className="ta-panel">
            <summary className="cursor-pointer text-body">직원 공유 링크 ›</summary>
            <div className="mt-4"><ShareLinkPanel /></div>
          </details>
          <details className="ta-panel" open={swapsOpen} onToggle={(e) => setSwapsOpen(e.currentTarget.open)}>
            <summary className="cursor-pointer text-body">교대 요청 {swaps > 0 && <span className="ta-tone-warn tabular">{swaps}</span>} ›</summary>
            <div className="mt-4"><SwapRequests staff={week.staff} onChanged={load} /></div>
          </details>
        </div>
      )}

      {editing && week && (
        <ShiftEditor target={editing} presets={week.presets} onSave={saveCell} onClose={() => setEditing(null)} onEditPresets={() => setEditingPresets(true)} />
      )}
      {editingPresets && week && (
        <PresetEditor presets={week.presets} storeLabel={STORES.find((s) => s.id === store)?.short ?? store} onSave={savePresets} onClose={() => setEditingPresets(false)} />
      )}

      {noteDate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/20 p-4" onClick={() => setNoteDate(null)}>
          <div role="dialog" aria-modal="true" className="ta-card w-full max-w-[420px]" onClick={(e) => e.stopPropagation()}>
            <h2 className="m-0 text-title">{fmtMd(noteDate)} 메모</h2>
            <textarea aria-label="메모" className="ta-input mt-4 h-[140px] w-full py-2 short:mt-2" value={noteText} onChange={(e) => setNoteText(e.target.value)} />
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="ta-btn" onClick={() => setNoteDate(null)}>닫기</button>
              <button type="button" className="ta-btn-primary" onClick={saveNote}>저장</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
