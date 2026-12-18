import { ROAST_FIGURES } from '@/lib/garden/roasting/figures';
import './roast-figs.css';

// 그림 1~3 — 리포트에서 내보낸 SVG 묶음을 그대로 넣는다. 스타일은 roast-figs.css 가 .roast-figs 안에서만 건다.
export default function RoastFigure({ index }: { index: number }) {
  return <div className="roast-figs my-8 max-w-[960px]" dangerouslySetInnerHTML={{ __html: ROAST_FIGURES[index] }} />;
}
