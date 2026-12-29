import type { RoastBlock, RoastSeg } from '@/lib/garden/roasting/content';
import { ROAST_SOURCES } from '@/lib/garden/roasting/content';
import RoastCite from './RoastCite';
import RoastFigure from './RoastFigure';

// 로스팅 교육 화면의 본문 — 문단 · 소제목 · 표 · 그림. 데이터는 lib/garden/roasting/content.ts.
const th = 'px-3 py-1.5 text-left text-caption font-normal text-muted-foreground first:pl-0 border-b border-foreground';
const td = 'border-t border-border px-3 py-1.5 align-top text-body first:pl-0';

const Seg = ({ seg }: { seg: RoastSeg }) => {
  if (typeof seg === 'string') return <>{seg}</>;
  if ('cite' in seg) return <RoastCite n={seg.cite} />;
  return <span className="text-caption text-muted-foreground">{seg.tag}</span>;
};

export function RoastBlocks({ blocks }: { blocks: RoastBlock[] }) {
  return (
    <>
      {blocks.map((b, i) => {
        if (b.type === 'p')
          return (
            <p key={i} className="ta-prose m-0 mb-4 text-body">
              {b.segs.map((s, j) => (
                <Seg key={j} seg={s} />
              ))}
            </p>
          );
        if (b.type === 'h3')
          return (
            <h3 key={i} className="m-0 mb-2 mt-10 text-body font-medium">
              {b.text}
            </h3>
          );
        if (b.type === 'fig') return <RoastFigure key={i} index={b.index} />;
        return (
          <div key={i} className="my-6 overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse">
              <thead>
                <tr>
                  {b.head.map((h) => (
                    <th key={h} className={th}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {b.rows.map((r) => (
                  <tr key={r[0]}>
                    {r.map((c, j) => (
                      <td key={j} className={j === 0 ? `${td} whitespace-nowrap` : td}>
                        {c}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </>
  );
}

export function RoastSourceList() {
  return (
    <ol className="m-0 grid list-none gap-x-8 gap-y-1.5 p-0 lg:grid-cols-2">
      {ROAST_SOURCES.map((s, i) => (
        <li key={s.url} id={`roast-src-${i + 1}`} className="grid scroll-mt-24 grid-cols-[2rem_1fr] text-caption">
          <span className="tabular text-muted-foreground">[{i + 1}]</span>
          <span className="min-w-0 break-words">
            <a href={s.url} target="_blank" rel="noreferrer" className="underline decoration-border underline-offset-2 hover:decoration-foreground">
              {s.label}
            </a>
          </span>
        </li>
      ))}
    </ol>
  );
}
