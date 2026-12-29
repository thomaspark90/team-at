import type { BoardCard } from '@/lib/garden/board';
import { BOARD_COLUMNS } from '@/lib/garden/board';
import Link from 'next/link';
import { TypeDot } from './HomeRows';

// 팀 전체 — 할 일 · 진행 중 · 완료 순서로 한 줄씩. 줄 오른쪽에 지금 단계와 맡은 사람.
// (예전 3열 카드 보드를 휴대폰에서 읽히는 목록으로 — 2026-12-29 홈 탭 개편)
export default function TeamList({ cards }: { cards: BoardCard[] }) {
  if (cards.length === 0) {
    return <p className="m-0 py-3 text-body text-muted-foreground">아직 올라온 일이 없어요.</p>;
  }
  return (
    <div className="space-y-6">
      {BOARD_COLUMNS.map((col) => {
        const list = cards.filter((c) => c.column === col.id);
        if (list.length === 0) return null;
        return (
          <div key={col.id}>
            <p className="ta-label m-0">
              {col.label} <span className="tabular">{list.length}</span>
            </p>
            {list.map((c) => (
              <Link key={c.id} href={c.href} className="flex min-h-12 items-center gap-3 py-3 text-foreground no-underline">
                <TypeDot card={c} />
                <span className="min-w-0 flex-1 truncate text-body">{c.title}</span>
                <span className="shrink-0 text-caption text-muted-foreground">
                  {c.steps.find((s) => s.state === 'current')?.label ?? '완료'}
                  {c.mine ? ' · 나' : c.assignees[0] ? ` · ${c.assignees[0].split('@')[0]}` : ''}
                </span>
              </Link>
            ))}
          </div>
        );
      })}
    </div>
  );
}
