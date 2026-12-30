'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import PageShell from '@/components/PageShell';
import GardenNav from '@/components/garden/GardenNav';
import { badgeClass } from '@/components/nav/NavMenu';
import { PEOPLE_TABS } from '@/lib/schedule/people';
import { usePending } from './usePending';

// 인사 화면 공통 머리 — 제목 「스케줄」(2026-12-29 대표 지시: 탭 줄 이름과 같게. 그 전에는 「인사」) + 화면을 넘기는 밑줄 탭(근무표 · 직원 명부 · 연차 · 근무시간). 탭 옆 숫자 = 처리할 신청.
// 운영진이 아니면 근무표만 볼 수 있어 탭을 감추고 제목도 「근무표」로 둔다.
// 이 틀 안쪽은 낮은 버튼(.ta-btnc — 2026-12-30 대표 선택 · 시안 C)으로 그린다. 몸 밖으로 띄우는 창(MyOvertime)은 창에 같은 클래스를 붙인다.
// actions — 제목 오른쪽 위(근무표의 지점 드롭다운).
export default function PeopleShell({ actions, children }: { actions?: ReactNode; children: ReactNode }) {
  const pathname = usePathname();
  const pending = usePending();
  const editor = !!pending?.editor;
  // 확인 전에는 「스케줄」로 — 운영진 화면에서 제목이 바뀌어 보이지 않게
  const title = pending === undefined || editor ? '스케줄' : pathname === '/garden/schedule' ? '근무표' : '스케줄';
  return (
    <PageShell nav={<GardenNav />} title={title} actions={actions}>
      {/* 확인 전에도 탭 한 줄 높이를 잡아 둔다 — 아래 표가 밀리지 않게 */}
      {(pending === undefined || editor) && (
        <nav aria-label="스케줄 화면" className="ta-utabs mb-8 min-h-10 print:hidden">
          {editor &&
            PEOPLE_TABS.map((t) => {
              const on = pathname === t.href;
              const n = t.count(pending!);
              return (
                <Link key={t.href} href={t.href} aria-current={on ? 'page' : undefined} className={`ta-utab gap-1 ${on ? 'ta-utab-on' : ''}`}>
                  {t.label}
                  {n > 0 && <span className={badgeClass}>{n}</span>}
                </Link>
              );
            })}
        </nav>
      )}
      {/* 버튼 모양 시안 C(globals.css .ta-btnc) — 스케줄 · 인사 화면에만. contents 라 배치는 그대로 */}
      <div className="ta-btnc contents">{children}</div>
    </PageShell>
  );
}
