'use client';

import { useState } from 'react';
import Chevron from '@/components/garden/checklist/Chevron';

// 하는 방법(2026-12-15) — 매니저가 적은 매뉴얼을 업무 아래에 보여 준다. 짧은 한 줄은 그대로, 길면 두 줄만 보이고 눌러서 펼친다.
export default function ItemGuide({ text, label }: { text: string; label: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 60 || text.includes('\n');
  return (
    <div className="pb-2">
      <p className={`whitespace-pre-line text-caption text-muted-foreground ${long && !open ? 'line-clamp-2' : ''}`}>{text}</p>
      {long && (
        <button type="button" className="-mb-2 min-h-10 text-caption text-foreground" aria-expanded={open} aria-label={`${label} 하는 방법 ${open ? '접기' : '모두 보기'}`} onClick={() => setOpen((v) => !v)}>
          방법 <Chevron open={open} className="ml-1 align-middle" />
        </button>
      )}
    </div>
  );
}
