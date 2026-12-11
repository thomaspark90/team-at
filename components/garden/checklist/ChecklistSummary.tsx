'use client';

import { groupBySection, unfinishedItems } from '@/lib/checklist/logic';
import { SHIFT_LABEL, type ChecklistCard } from '@/lib/checklist/types';

// 확정 단계(2026-12-11) — 체크는 누를 때마다 저장되고, [확정]을 누르면 여기서 진행 상황을 확인한 뒤 제출한다.
// 구역별 완료 수 · 남은 항목 · 못 한 항목(사유) · 체크한 사람을 한 장에 보여 준다.
// 다 하지 않아도 제출할 수 있다 — 체크하지 않은 항목은 '안 함'으로 남는다(2026-12-11 대표 결정, 못 한 사유는 받지 않는다).

export default function ChecklistSummary({
  card,
  canSubmit,
  submitting,
  submitterName,
  waitingFor,
  onSubmit,
  onClose,
}: {
  card: ChecklistCard;
  canSubmit: boolean;
  submitting: boolean;
  submitterName: string | null; // 공용 기기에서 고른 사람 — 이 이름으로 제출된다
  waitingFor: string | null; // 제출할 수 없을 때 제출하는 사람(책임자)
  onSubmit: () => void;
  onClose: () => void;
}) {
  const checkOf = new Map(card.checks.map((c) => [c.itemId, c]));
  const remaining = unfinishedItems(card.items, card.checks);
  const done = card.items.filter((i) => checkOf.get(i.id)?.status === 'done').length;
  const skipped = card.items.filter((i) => checkOf.get(i.id)?.status === 'skipped');
  const byPerson = new Map<string, number>();
  for (const i of card.items) {
    const c = checkOf.get(i.id);
    if (c) byPerson.set(c.doneByName, (byPerson.get(c.doneByName) ?? 0) + 1);
  }

  return (
    <div className="mt-5 rounded-md p-4 shadow-inset">
      <h3 className="text-title">{SHIFT_LABEL[card.shiftType]} 진행 상황</h3>
      <p className="mt-1 text-body">
        완료 {done} · 못 함 {skipped.length} · <span className={remaining.length ? 'text-amber-600' : 'text-emerald-600'}>남음 {remaining.length}</span>
        <span className="text-muted-foreground"> / 전체 {card.items.length}</span>
      </p>

      <ul className="mt-3 space-y-1">
        {groupBySection(card.items).map((g) => {
          const finished = g.items.filter((i) => checkOf.has(i.id)).length;
          return (
            <li key={g.section} className="flex justify-between gap-3 text-body">
              <span>{g.section}</span>
              <span className={finished === g.items.length ? 'text-emerald-600' : 'text-muted-foreground'}>
                {finished} / {g.items.length}
              </span>
            </li>
          );
        })}
      </ul>

      {remaining.length > 0 && (
        <div className="mt-4">
          <p className="ta-label !mb-1 normal-case tracking-normal">안 한 항목</p>
          <p className="text-caption text-muted-foreground">이대로 제출하면 아래 항목은 &apos;안 함&apos;으로 남습니다.</p>
          <ul className="mt-1 list-inside list-disc text-body text-amber-600">
            {remaining.map((i) => (
              <li key={i.id}>{i.label}</li>
            ))}
          </ul>
        </div>
      )}
      {skipped.length > 0 && (
        <div className="mt-4">
          <p className="ta-label !mb-1 normal-case tracking-normal">못 한 항목</p>
          <ul className="space-y-1 text-body">
            {skipped.map((i) => (
              <li key={i.id}>
                {i.label} <span className="text-caption text-amber-600">— {checkOf.get(i.id)?.skipReason}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {byPerson.size > 0 && (
        <p className="mt-4 text-caption text-muted-foreground">
          체크한 사람: {Array.from(byPerson, ([name, n]) => `${name} ${n}개`).join(' · ')}
        </p>
      )}

      <div className="mt-5 flex flex-col gap-2 sm:flex-row">
        {canSubmit ? (
          <button type="button" className="ta-btn-primary h-12 flex-1" onClick={onSubmit} disabled={submitting || card.items.length === 0}>
            {submitting ? '제출하는 중' : remaining.length > 0 ? `${remaining.length}개 안 한 채로 제출` : `${submitterName ? `${submitterName} 이름으로 ` : ''}${SHIFT_LABEL[card.shiftType]} 제출`}
          </button>
        ) : (
          <p className="flex-1 text-body text-muted-foreground">제출은 {waitingFor ?? '책임자'}님이 합니다</p>
        )}
        <button type="button" className="ta-btn h-12 sm:w-40" onClick={onClose}>
          계속 체크하기
        </button>
      </div>
    </div>
  );
}
