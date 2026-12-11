'use client';

import { groupBySection, unfinishedItems } from '@/lib/checklist/logic';
import { SHIFT_LABEL, type ChecklistCard } from '@/lib/checklist/types';
import { progressTone } from './progressTone';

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
    <div className="mt-8 space-y-2">
      {/* 머리 카드(ChecklistHero)와 같은 결 — 작은 라벨 + 값, 구역은 파스텔 진행 줄, 가로선 없음. 주황은 '남음' 숫자 한 곳에만 */}
      <section className="rounded-[22px] bg-muted/50 p-5">
        <h3 className="text-title">{SHIFT_LABEL[card.shiftType]} 진행 상황</h3>
        <dl className="mt-6 flex gap-6">
          <div>
            <dt className="text-caption text-muted-foreground">완료</dt>
            <dd className="text-body">{done}</dd>
          </div>
          <div>
            <dt className="text-caption text-muted-foreground">남음</dt>
            <dd className={`text-body ${remaining.length ? 'text-amber-600' : 'text-emerald-600'}`}>{remaining.length}</dd>
          </div>
          <div>
            <dt className="text-caption text-muted-foreground">전체</dt>
            <dd className="text-body">{card.items.length}</dd>
          </div>
          {byPerson.size > 0 && (
            <div className="min-w-0">
              <dt className="text-caption text-muted-foreground">체크한 사람</dt>
              <dd className="truncate text-body">{Array.from(byPerson, ([name, n]) => `${name} ${n}`).join(' · ')}</dd>
            </div>
          )}
        </dl>
      </section>

      <ul className="space-y-2">
        {groupBySection(card.items).map((g) => {
          const finished = g.items.filter((i) => checkOf.has(i.id)).length;
          const pct = g.items.length ? Math.round((finished / g.items.length) * 100) : 0;
          return (
            <li key={g.section} className="relative flex h-11 items-center justify-between gap-3 overflow-hidden rounded-2xl bg-muted/40 px-5 text-body">
              <span aria-hidden className="absolute inset-y-0 left-0 rounded-2xl" style={{ width: `${pct}%`, background: progressTone(pct) }} />
              <span className="relative truncate">{g.section}</span>
              <span className="tabular relative shrink-0 text-muted-foreground">
                {finished} / {g.items.length}
              </span>
            </li>
          );
        })}
      </ul>

      {remaining.length > 0 && (
        <div className="px-1 pt-8">
          <p className="ta-label !mb-1 normal-case tracking-normal">안 한 항목 {remaining.length}</p>
          <p className="text-caption text-muted-foreground">이대로 제출하면 아래 항목은 &apos;안 함&apos;으로 남습니다.</p>
          <ul className="mt-2">
            {remaining.map((i) => (
              <li key={i.id} className="flex items-center gap-3 py-2 text-body">
                <span aria-hidden className="h-5 w-5 shrink-0 rounded-full ring-1 ring-inset ring-muted-foreground/40" />
                {i.label}
              </li>
            ))}
          </ul>
        </div>
      )}
      {skipped.length > 0 && (
        <div className="px-1 pt-6">
          <p className="ta-label !mb-1 normal-case tracking-normal">못 한 항목</p>
          <ul className="space-y-1 text-body">
            {skipped.map((i) => (
              <li key={i.id}>
                {i.label} <span className="text-caption text-muted-foreground">— {checkOf.get(i.id)?.skipReason}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-col gap-2 pt-6">
        {canSubmit ? (
          <button type="button" className="ta-btn-primary h-12 w-full rounded-2xl" onClick={onSubmit} disabled={submitting || card.items.length === 0}>
            {submitting ? '제출하는 중' : remaining.length > 0 ? `${remaining.length}개 안 한 채로 제출` : `${submitterName ? `${submitterName} 이름으로 ` : ''}${SHIFT_LABEL[card.shiftType]} 제출`}
          </button>
        ) : (
          <p className="text-body text-muted-foreground">제출은 {waitingFor ?? '책임자'}님이 합니다</p>
        )}
        <button type="button" className="h-12 w-full rounded-2xl bg-muted/40 text-body" onClick={onClose}>
          계속 체크하기
        </button>
      </div>
    </div>
  );
}
