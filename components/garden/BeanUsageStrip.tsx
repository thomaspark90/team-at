'use client';

import Link from 'next/link';
import { Fragment, useEffect, useState } from 'react';
import type { StoreBeanUsage } from '@/lib/garden/bean-usage';

// 원두 일 사용량 스트립 — 작업 보드 제목 아래, 날씨 한 줄 바로 밑(2026-09-13 대표 지시).
// 발주가 1kg 단위라 kg/일로만 보여준다. 산식·전제는 lib/garden/bean-usage 주석이 정본.
// 참고 줄이라 데이터가 없거나(재무 역할 없음·판교) 조회 실패면 조용히 생략한다.

const STORE_LABEL: Record<string, string> = { pangyo: '판교', yangjae: '양재천' };
const BEAN_SHORT: Record<string, string> = { '스테이(메인)': '스테이', '라이트(시즈널)': '라이트', 디카페인: '디카페인' };

// alignEnd: 오른쪽 정렬 — 가든 홈 머리줄(2026-11-20 대표 지시). 원두마다 한 줄, 제목은 원두 사용량 화면 링크.
export default function BeanUsageStrip({ alignEnd = false }: { alignEnd?: boolean }) {
  const [stores, setStores] = useState<StoreBeanUsage[] | null>(null);

  useEffect(() => {
    fetch('/api/garden-bean-usage', { cache: 'no-store' })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? `조회 실패 (${r.status})`);
        setStores(j.stores ?? []);
      })
      .catch(() => setStores([]));
  }, []);

  if (!stores || stores.length === 0) return null;

  return (
    <div className="mt-7 space-y-3">
      {stores.map((s) => {
        return (
          <div key={s.store} className={`flex flex-col gap-1 text-body ${alignEnd ? 'items-end text-right' : 'items-start'}`}>
            {/* 제목을 누르면 원두 사용량 화면(/garden/bean-usage)으로 — 산출 기준·일별 그래프는 거기서(2026-12-08 대표 결정) */}
            <Link href="/garden/bean-usage" className="text-muted-foreground no-underline hover:text-foreground">
              원두 사용량 · {STORE_LABEL[s.store] ?? s.store} <span className="text-caption">자세히 ›</span>
            </Link>
            {/* 원두마다 한 줄 — 이름·주중·주말 세 칸을 맞춰 세로로 읽히게 */}
            <div className="tabular grid grid-cols-[auto_auto_auto] gap-x-4 gap-y-1 whitespace-nowrap">
              {s.beans.map((b) => (
                <Fragment key={b.bean}>
                  <span className="text-foreground">{BEAN_SHORT[b.bean] ?? b.bean}</span>
                  <span>
                    <span className="text-muted-foreground">주중</span> {b.weekday.kgPerDay.toFixed(1)}kg
                  </span>
                  <span>
                    <span className="text-muted-foreground">주말</span> {b.weekend.kgPerDay.toFixed(1)}kg
                  </span>
                </Fragment>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
