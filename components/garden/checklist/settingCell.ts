// 설정 상자의 칸(2026-12-11 시안 C) — 조 · 파트 · 체크 기한 · 의견이 2 × 2 칸으로 놓이고, 칸을 누르면 상자 안 네 칸 아래에 편집 목록이 펼쳐진다.
// 각 설정 컴포넌트는 <section className="contents"> 로 칸(버튼)과 본문을 부모 격자에 바로 내놓는다 — 본문은 두 칸을 다 쓰고 맨 뒤로 간다.
// 한 번에 하나만 펼치고(부모가 open 을 쥔다), 하나가 펼쳐져 있으면 나머지 칸은 흐리게(dim).
export interface CellProps {
  open: boolean;
  dim?: boolean;
  onToggle: () => void;
}
export const CELL = (dim?: boolean) => `min-w-0 self-start py-1 text-left align-top transition-opacity ${dim ? 'opacity-30' : ''}`;
export const CELL_LABEL = (open: boolean) => `block text-caption ${open ? 'text-foreground' : 'text-muted-foreground'}`;
export const CELL_BODY = 'order-last col-span-2 mt-2 border-t border-border pt-2';
