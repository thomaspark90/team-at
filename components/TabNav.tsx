'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import ThemeToggle, { ThemeOptions } from '@/components/ThemeToggle';
import { SECTIONS, inAccounting } from '@/lib/access/sections';
import { fetchMyAccess } from '@/lib/access/tab-access-client';
import { isOwner } from '@/lib/finance/access';
import { forgetHomeStore } from '@/lib/garden/home-store-client';

const TABS = SECTIONS.map((s) => ({ href: s.href, label: s.label, key: s.key, desc: s.desc }));

export default function TabNav() {
  const pathname = usePathname();
  const router = useRouter();
  // undefined = 로딩 중, null = 전체 허용. 실제 차단은 미들웨어가 하고 여기선 숨김만.
  const [allowed, setAllowed] = useState<string[] | null | undefined>(undefined);
  // 설정(계정별 접근 권한 관리) — 토글 대상이 아니라 admin 역할에게만 항상 노출.
  const [isAdmin, setIsAdmin] = useState(false);
  // 모바일 햄버거 메뉴 — 좁은 화면에서 섹션·테마·로그아웃을 패널로 정리(2026-08-08)
  const [menuOpen, setMenuOpen] = useState(false);
  // 로그인한 계정 — 로그아웃 아래에 표시. 매장 태블릿처럼 여러 계정을 돌려 쓰는 기기에서
  // 지금 어떤 계정인지(권한이 왜 이런지) 바로 알 수 있게 (2026-10-31)
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    createClient()
      .auth.getUser()
      .then(({ data }) => setEmail(data.user?.email ?? null))
      .catch(() => {});
  }, []);

  useEffect(() => {
    // GardenNav와 같은 응답을 쓰므로 공유 캐시로 중복 fetch를 없앤다
    fetchMyAccess().then((a) => {
      setAllowed(a.sections);
      setIsAdmin(a.isAdmin);
    });
  }, []);

  // 나비에 표시할 탭 — 섹션 토글로 막힌 것도 지우지 않고 비활성으로 그대로 둔다(2026-08-09,
  // GardenNav와 동일 처리: 어떤 섹션이 있는지, 왜 못 들어가는지 알 수 있게). admin 전용 설정
  // 탭은 토글 대상이 아니라 admin일 때만 추가되고 항상 활성.
  // 문서(내부 공유 문서 · 링크 발급) — 대표 계정에만 노출. 실제 차단은 /docs 페이지가 서버에서 한다(2026-11-03)
  const navTabs = [
    ...TABS,
    ...(isOwner(email) ? [{ href: '/docs', label: '문서', key: 'owner-docs', desc: '링크 공유용 내부 문서' }] : []),
    ...(isAdmin ? [{ href: '/settings', label: '설정', key: 'admin-settings', desc: '계정별 접근 권한 관리 — 직원 명부로 이동' }] : []),
  ];
  const isTabAllowed = (key: string) =>
    key === 'admin-settings' || key === 'owner-docs' || !Array.isArray(allowed) || allowed.includes(key);

  // 페이지 이동 시 햄버거 메뉴 닫기
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    forgetHomeStore();
    router.push('/');
  };

  return (
    // sticky + 반투명 블러(2026-09-09 소프트 UI): 전역 바 44px 한 줄, 아래 로컬 내비는 그림자로 구분. 모바일 패널(absolute)의 기준이기도 하다
    <header className="sticky top-0 z-30 border-b border-border/70 bg-background/85 backdrop-blur">
      {/* 데스크톱은 3칸 격자(왼쪽 로고 · 가운데 섹션 · 오른쪽 계정) — 양옆 칸 폭을 같게 해 섹션 줄이 화면 정중앙에 오고,
          아래 로컬 내비(가운데 정렬)와 중심이 맞는다(2026-11-26 대표 지시). 전에는 로고보다 오른쪽 계정 칸이 넓어 그 차이의 절반만큼 왼쪽으로 치우쳤다.
          창이 좁아지면 오른쪽 칸의 계정 이메일이 먼저 말줄임으로 줄어 가운데를 지키고(약 730px 까지), 그보다 좁으면 섹션 줄이 가로 스크롤 */}
      <div className="mx-auto flex h-11 max-w-[1400px] items-center justify-between gap-2 px-4 sm:grid sm:grid-cols-[1fr_auto_1fr] sm:gap-6 sm:px-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-team-at.png" alt="TEAM at" className="h-6 w-auto shrink-0 dark:invert sm:justify-self-start" />

        {/* 모바일에선 섹션 링크를 숨기고 햄버거 패널에 넣는다 — 가로 스크롤로 잘려 보이던 문제 해소 */}
        <nav className="scrollbar-hide hidden min-w-0 items-center gap-1 overflow-x-auto sm:flex">
          {navTabs.map((tab) => {
            if (!isTabAllowed(tab.key)) {
              return (
                <span
                  key={tab.href}
                  aria-disabled="true"
                  title="접근 권한이 없어요"
                  className="shrink-0 cursor-not-allowed whitespace-nowrap px-2.5 py-1.5 text-body text-muted-foreground/40 sm:px-3"
                >
                  {tab.label}
                </span>
              );
            }
            const p = pathname ?? '';
            const active =
              tab.href === '/dashboard'
                ? inAccounting(p)
                : tab.key === 'report'
                  ? p.startsWith('/finance') && !inAccounting(p)
                  : p === tab.href || p.startsWith(tab.href + '/');
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={active ? 'page' : undefined}
                title={tab.desc}
                className={`shrink-0 whitespace-nowrap px-2.5 py-1.5 text-body transition-colors sm:px-3 ${
                  active ? 'font-medium text-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>

        {/* 데스크톱 — 테마 드롭다운 + 로그아웃 */}
        <div className="hidden min-w-[5.5rem] items-center justify-end gap-3 sm:flex">
          <ThemeToggle />
          {/* 로그아웃 + 그 아래 로그인 계정 — 44px 바 안에 두 줄로 */}
          <div className="flex min-w-0 flex-col items-end" style={{ lineHeight: 1.2 }}>
            <button
              onClick={handleLogout}
              className="whitespace-nowrap text-caption text-muted-foreground transition-colors hover:text-foreground"
            >
              로그아웃
            </button>
            {email && (
              <span className="text-caption text-muted-foreground/70" title="로그인한 계정" style={{ maxWidth: 'min(220px, 100%)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {email}
              </span>
            )}
          </div>
        </div>

        {/* 모바일 — 햄버거 버튼 */}
        <button
          onClick={() => setMenuOpen((v) => !v)}
          aria-label={menuOpen ? '메뉴 닫기' : '메뉴 열기'}
          aria-expanded={menuOpen}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground sm:hidden"
        >
          {menuOpen ? (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          ) : (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          )}
        </button>
      </div>

      {/* 모바일 햄버거 패널 — 헤더 아래를 통째로 덮는 풀스크린 화이트 레이어(FRAMA 무드).
          본문을 밀어내지 않고, 접힘/펼침은 트랜지션(닫힘 애니메이션을 위해 항상 렌더). */}
      <nav
        aria-label="모바일 메뉴"
        aria-hidden={!menuOpen}
        className={`absolute left-0 right-0 top-full z-40 h-[calc(100dvh-2.75rem)] overflow-y-auto bg-background/95 shadow-float backdrop-blur-sm transition-all duration-200 ease-out sm:hidden ${
          menuOpen ? 'visible translate-y-0 opacity-100' : 'invisible -translate-y-2 opacity-0'
        }`}
      >
        <div className="flex h-full flex-col px-6 pb-8 pt-7">
          {/* 섹션 링크 — 큰 타이포, 현재 위치만 진하게 */}
          <div className="flex flex-col">
            {navTabs.map((tab) => {
              if (!isTabAllowed(tab.key)) {
                return (
                  <span
                    key={tab.href}
                    aria-disabled="true"
                    className="cursor-not-allowed py-2 text-title leading-snug tracking-[-0.3px] text-foreground/25"
                  >
                    {tab.label}
                  </span>
                );
              }
              const p = pathname ?? '';
              const active =
                tab.href === '/dashboard'
                  ? inAccounting(p)
                  : tab.key === 'report'
                    ? p.startsWith('/finance') && !inAccounting(p)
                    : p === tab.href || p.startsWith(tab.href + '/');
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setMenuOpen(false)}
                  className={`py-2 text-title leading-snug tracking-[-0.3px] transition-colors ${
                    active ? 'font-medium text-foreground' : 'text-foreground/55 hover:text-foreground'
                  }`}
                >
                  {tab.label}
                </Link>
              );
            })}
          </div>

          {/* 남는 공간을 위·아래 반씩 — 유틸리티가 맨 밑에 붙어 링크와 너무 벌어지던 것을 절반으로 */}
          <div className="flex-1" />

          {/* 하단 유틸리티 — 헤어라인 구분의 조용한 행들 */}
          <div className="flex items-center justify-between border-t border-border py-3.5">
            <span className="text-body text-muted-foreground">테마</span>
            <ThemeOptions />
          </div>
          <button
            onClick={handleLogout}
            className="flex items-center justify-between border-t border-border py-3.5 text-left text-body text-muted-foreground transition-colors hover:text-foreground"
          >
            로그아웃
            <span aria-hidden>›</span>
          </button>
          {email && (
            <span className="-mt-1.5 break-all pb-2 text-caption text-muted-foreground/70" title="로그인한 계정">
              {email}
            </span>
          )}

          <div className="flex-1" />
        </div>
      </nav>
    </header>
  );
}
