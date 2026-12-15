import type { ReactNode } from 'react';

// 가든 설정의 묶음 하나(D3) — 위 진한 괘선 + 제목(22) + 한 줄 설명(선택). 요약 링크가 id 로 내려온다.
export default function SettingsSection({ id, title, desc, aside, children }: { id: string; title: string; desc?: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="ta-panel scroll-mt-28">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-title font-medium">{title}</h2>
          {desc && <p className="ta-prose mt-1 break-keep text-body text-muted-foreground">{desc}</p>}
        </div>
        {aside}
      </div>
      <div className="mt-6">{children}</div>
    </section>
  );
}
