'use client';

import { useState } from 'react';
import { changerName, changeTime } from '@/lib/garden/price-log';

// 판매가 변경 기록 — 언제 · 누가 · 얼마에서 얼마로(2026-12-17 대표 요청).
// 최근 한 줄은 늘 보이고, 나머지는 [전체 N건]으로 펼친다. 양재천 책정가와 판교 산식표가 같이 쓴다.

export interface PriceLogLine {
  at: string;
  byName: string;
  text: string;
}

export default function PriceLog({ lines, label }: { lines: PriceLogLine[]; label: string }) {
  const [open, setOpen] = useState(false);
  if (lines.length === 0) return null;
  return (
    <div className="tabular text-caption" style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
      <span className="text-muted-foreground" style={{ display: 'flex', gap: 12, alignItems: 'baseline' }}>
        {label}
        {lines.length > 1 && (
          <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className={`fc-txt ${open ? 'on' : ''}`}>
            {open ? '접기' : `전체 ${lines.length}건`}
          </button>
        )}
      </span>
      {(open ? lines : lines.slice(0, 1)).map((l, i) => (
        <span key={`${l.at}-${i}`} style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 12px' }}>
          <span className="text-muted-foreground">{changeTime(l.at)}</span>
          <span>{changerName(l.byName)}</span>
          <span>{l.text}</span>
        </span>
      ))}
    </div>
  );
}
