// 카테고리 비중 — 판매량 / 매출 두 개의 가로 막대 묶음(서로 다른 단위라 축을 나눈다).
// 막대 길이 = 비중, 끝에 값과 비중을 직접 적는다(색만으로 구분하지 않게). 서버 컴포넌트.
import Link from 'next/link';

export type ShareLine = { key: string; label: string; href?: string; color: string; qty: number; supply: number };

const n0 = (n: number) => Math.round(n).toLocaleString('ko-KR');

function Bars({ title, unit, lines, pick }: { title: string; unit: string; lines: ShareLine[]; pick: (l: ShareLine) => number }) {
  const total = lines.reduce((s, l) => s + pick(l), 0);
  const max = Math.max(1, ...lines.map(pick));
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3">
      <h3 className="m-0 text-body font-medium">
        {title} <span className="text-caption font-normal text-muted-foreground">({unit})</span>
      </h3>
      <div className="flex flex-col gap-2.5">
        {lines.map((l) => {
          const v = pick(l);
          const share = total > 0 ? (v / total) * 100 : 0;
          return (
            <div key={l.key} className="grid items-center gap-3" style={{ gridTemplateColumns: '88px 1fr' }}>
              <span className="truncate text-body" title={l.label}>
                {l.href ? (
                  <Link href={l.href} className="hover:underline">
                    {l.label}
                  </Link>
                ) : (
                  l.label
                )}
              </span>
              <div className="flex min-w-0 items-center gap-2">
                <div
                  title={`${l.label} · ${n0(v)}${unit === '원, VAT 별도' ? '원' : '개'} · ${share.toFixed(1)}%`}
                  style={{ width: `${Math.max(0.5, (v / max) * 72)}%`, height: 18, background: l.color, borderRadius: '0 4px 4px 0' }}
                />
                <span className="tabular whitespace-nowrap text-caption">
                  {n0(v)} <span className="text-muted-foreground">· {share.toFixed(1)}%</span>
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function ShareBars({ lines }: { lines: ShareLine[] }) {
  if (lines.length === 0) return null;
  return (
    <div className="flex flex-col gap-8 md:flex-row md:gap-12">
      <Bars title="판매량" unit="개" lines={lines} pick={(l) => l.qty} />
      <Bars title="매출" unit="원, VAT 별도" lines={lines} pick={(l) => l.supply} />
    </div>
  );
}
