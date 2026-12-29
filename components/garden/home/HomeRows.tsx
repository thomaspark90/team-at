import Link from 'next/link';
import type { BoardCard } from '@/lib/garden/board';
import { BOARD_TYPES } from '@/lib/garden/board';

// 가든 홈의 줄 부품 — 줄 전체가 누르는 자리(48px 이상), 오른쪽 끝에 「›」 하나.

const colorOf = (c: BoardCard) => BOARD_TYPES.find((t) => t.id === c.type)!.color;

export const TypeDot = ({ card }: { card: BoardCard }) => (
  <span aria-hidden className="shrink-0" style={{ width: 7, height: 7, borderRadius: 2, background: colorOf(card) }} />
);

const ROW = 'flex min-h-12 w-full items-center gap-3 py-3 text-left text-foreground no-underline';

/** 내 차례 한 줄 — 할 일 이름, 아래 작은 글자로 할 행동 · 참고. 누르면 그 일을 하는 화면으로 */
export function TaskRow({ card }: { card: BoardCard }) {
  return (
    <Link href={card.href} className={ROW}>
      <TypeDot card={card} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body">{card.title}</span>
        <span className="block truncate text-caption text-muted-foreground">
          {card.actionLabel}
          {card.meta[0] ? ` · ${card.meta[0].text}` : ''}
        </span>
      </span>
      <span aria-hidden className="text-body text-muted-foreground">›</span>
    </Link>
  );
}

/** 다른 화면으로 가는 줄 */
export function GoRow({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className={`${ROW} text-body`}>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span aria-hidden className="text-muted-foreground">›</span>
    </Link>
  );
}
