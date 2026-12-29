'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { GARDEN_NAV, GARDEN_NAV_MORE, GARDEN_TABS, WORDS_CHANGED_EVENT, tabForPath, type GardenNavEntry } from '@/lib/garden/tabs';
import { REVIEWS_CHANGED_EVENT } from '@/lib/garden/review-constants';
import { fetchMyAccess } from '@/lib/access/tab-access-client';
import { NAV_COUNTS_CHANGED_EVENT, fetchNavCounts } from '@/lib/garden/nav-counts-client';
import { pendingTotal } from '@/lib/schedule/people';
import { usePending } from '@/components/garden/people/usePending';
import LocalNav from '@/components/nav/LocalNav';
import NavLink from '@/components/nav/NavLink';
import NavMenu from '@/components/nav/NavMenu';

// 가든 로컬 내비 — 한 줄: 홈 · 필터커피 · 스케줄 · 체크리스트 · 설정 · 더보기 ▾ (구성은 lib/garden/tabs.ts GARDEN_NAV · GARDEN_NAV_MORE).
// 2026-09-09 탭 14개 나열 → 묶음으로 접음(소프트 UI 내비 통합). 권한·배지·리다이렉트 동작은 이전과 같다:
//  · 설정의 '가든 탭 권한'에서 허용된 탭만 활성, 미허용은 흐리게 자리 유지(왜 못 가는지 보이게).
//  · 미허용 경로 직접 접근 → 첫 허용 탭으로.
//  · 배지: 네이버 리뷰(처리 필요)·판매가 설정(책정 대기)·필터커피(레시피 미설정 원두)·제철 단어(검수 대기)·인사(처리할 신청). 묶음 라벨엔 합계.
export default function GardenNav() {
  const pathname = usePathname();
  const router = useRouter();
  // undefined = 로딩 중, null = 전체 허용
  const [allowed, setAllowed] = useState<string[] | null | undefined>(undefined);
  const [owner, setOwner] = useState(false); // 대표 전용 메뉴(세일즈) 표시
  const [reviewCount, setReviewCount] = useState(0);
  const [unpricedCount, setUnpricedCount] = useState(0);
  const [pendingWords, setPendingWords] = useState(0);
  const [recipeUnsetCount, setRecipeUnsetCount] = useState(0);

  // 인사 — 처리할 가입 · 연차 · 교대 신청(운영진만 센다)
  const people = usePending(allowed === null || !!allowed?.includes('schedule'));

  useEffect(() => {
    // TabNav와 같은 응답을 쓰므로 공유 캐시로 중복 fetch를 없앤다
    fetchMyAccess().then((a) => {
      setAllowed(a.mine);
      setOwner(a.isOwner);
    });
  }, []);

  useEffect(() => {
    if (allowed === undefined) return; // 권한 확인 전에는 부르지 않는다 — 확인 뒤 한 번만(예전엔 두 번씩 나갔다)
    if (Array.isArray(allowed) && !allowed.includes('reviews')) return;
    const refresh = () =>
      fetch('/api/garden-reviews/count', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : { count: 0 }))
        .then((j) => setReviewCount(j.count ?? 0))
        .catch(() => {});
    refresh();
    window.addEventListener(REVIEWS_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(REVIEWS_CHANGED_EVENT, refresh);
  }, [allowed, pathname]);

  // 판매가 미책정·레시피 미설정 — 묶음 API 한 번 + 30초 재사용(lib/garden/nav-counts-client).
  // 내가 발주·판매가·레시피를 바꾸면 그 화면이 invalidateNavCounts() 로 알려 바로 다시 센다
  useEffect(() => {
    if (allowed === undefined) return; // 권한 확인 전에는 부르지 않는다
    const can = (k: string) => allowed === null || allowed.includes(k);
    if (!can('saleprice') && !can('recipes')) return;
    let alive = true;
    const refresh = () =>
      fetchNavCounts().then((c) => {
        if (!alive) return;
        if (can('saleprice')) setUnpricedCount(c.unpriced);
        if (can('recipes')) setRecipeUnsetCount(c.unset);
      });
    refresh();
    window.addEventListener(NAV_COUNTS_CHANGED_EVENT, refresh);
    return () => {
      alive = false;
      window.removeEventListener(NAV_COUNTS_CHANGED_EVENT, refresh);
    };
  }, [allowed, pathname]);

  useEffect(() => {
    if (allowed === undefined) return; // 권한 확인 전에는 부르지 않는다 — 확인 뒤 한 번만(예전엔 두 번씩 나갔다)
    if (Array.isArray(allowed) && !allowed.includes('words')) return;
    const refresh = () =>
      fetch('/api/garden-words?scope=pending-count', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : { count: 0 }))
        .then((j) => setPendingWords(j.count ?? 0))
        .catch(() => {});
    refresh();
    window.addEventListener(WORDS_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(WORDS_CHANGED_EVENT, refresh);
  }, [allowed, pathname]);

  // 미허용 탭에 직접 접근하면 첫 허용 탭으로 리다이렉트
  useEffect(() => {
    if (!Array.isArray(allowed)) return;
    const current = tabForPath(pathname);
    if (current && !allowed.includes(current.key)) {
      const first = GARDEN_TABS.find((t) => allowed.includes(t.key));
      router.replace(first?.href ?? '/');
    }
  }, [allowed, pathname, router]);

  const visible = (key: string) => !Array.isArray(allowed) || allowed.includes(key);
  const badgeOf = (key: string) =>
    key === 'reviews'
      ? reviewCount
      : key === 'saleprice'
        ? unpricedCount
        : key === 'recipes'
          ? // 판매가 책정도 장부에서 한다(2026-11-24) — 판매가 권한이 있으면 미책정 건수를 장부 배지에 더한다
            recipeUnsetCount + (visible('saleprice') ? unpricedCount : 0)
          : key === 'words'
            ? pendingWords
            : key === 'schedule' && people
              ? pendingTotal(people)
              : 0;
  const current = tabForPath(pathname);

  const itemOf = (key: string) => {
    const t = GARDEN_TABS.find((x) => x.key === key)!;
    return {
      href: t.href,
      label: t.label,
      title: t.desc,
      active: current?.key === key,
      disabled: !visible(key),
      badge: visible(key) ? badgeOf(key) : 0,
    };
  };

  // 한 칸짜리 메뉴 — 메뉴에서 뺀 화면(hidden)에 있어도 이 칸이 켜지고, 대표 화면 권한이 없으면 볼 수 있는 첫 화면으로 연다
  const entryLink = (e: GardenNavEntry) => {
    const all = [...e.keys, ...(e.hidden ?? [])];
    const target = all.find(visible);
    const main = itemOf(e.keys[0]);
    return {
      ...main,
      label: e.navLabel ?? main.label,
      href: target ? GARDEN_TABS.find((x) => x.key === target)!.href : main.href,
      active: !!current && all.includes(current.key),
      disabled: !target,
    };
  };

  // 더보기 — 탭 줄에서 뺀 메뉴를 구역별로. 화면이 여럿인 묶음(분석)은 화면마다 한 줄로 푼다
  const shown = GARDEN_NAV.filter((e) => !e.ownerOnly || owner);
  const inMore = new Set(GARDEN_NAV_MORE.flatMap((s) => s.entries));
  const moreItems = GARDEN_NAV_MORE.flatMap((s) =>
    s.entries.flatMap((label) => {
      const e = shown.find((x) => x.label === label);
      if (!e) return [];
      return (e.keys.length === 1 ? [entryLink(e)] : e.keys.map(itemOf)).map((it) => ({ ...it, section: s.title }));
    }),
  );

  // 설정은 탭 줄에 그대로 둔다 — 오른쪽 슬롯은 모바일에서 숨겨져 설정에 못 들어가게 된다
  return (
    <LocalNav>
      {shown
        .filter((e) => !inMore.has(e.label))
        .map((e) =>
          e.keys.length === 1 ? (
            <NavLink key={e.label} {...entryLink(e)} />
          ) : (
            <NavMenu key={e.label} label={e.label} items={e.keys.map(itemOf)} />
          ),
        )}
      {moreItems.length > 0 && <NavMenu label="더보기" items={moreItems} />}
    </LocalNav>
  );
}
