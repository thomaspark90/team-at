import Link from 'next/link';
import { BEAN_USAGE_WINDOW_DAYS, type StoreBeanUsage } from '@/lib/garden/bean-usage';

// 원두 사용량 구획 — 상품 추이(/garden/sales)의 매출 요약 아래(2026-12-29 대표 결정).
// 가든 홈 머리줄에 있던 스트립을 여기로 옮겼다. 홈에는 날씨 아랫줄의 「원두 사용량 ›」 링크만 남는다.
// 산식·전제는 lib/garden/bean-usage 주석이 정본. 지점에 잔수가 없으면(판교) 구획째 생략한다.

const STORE_LABEL: Record<string, string> = { pangyo: '판교', yangjae: '양재천' };
const BEAN_SHORT: Record<string, string> = { '스테이(메인)': '스테이', '라이트(시즈널)': '라이트', 디카페인: '디카페인' };

export default function BeanUsagePanel({ stores }: { stores: StoreBeanUsage[] }) {
  if (stores.length === 0) return null;
  return (
    <section className="ta-panel">
      <h2 className="m-0 text-title font-medium">원두 사용량</h2>
      <p className="mt-1 text-body text-muted-foreground">
        최근 {BEAN_USAGE_WINDOW_DAYS}일 영업일의 하루 평균이에요. 에스프레소 메뉴 잔수로 계산하고 브루잉은 빠져요.
      </p>
      <div className="mt-6 space-y-8">
        {stores.map((s) => (
          <table key={s.store} className="tabular w-full max-w-[520px] border-collapse text-body">
            <thead>
              <tr className="border-b border-border text-caption text-muted-foreground">
                <th className="py-2 text-left font-normal">{STORE_LABEL[s.store] ?? s.store}</th>
                <th className="py-2 text-right font-normal">주중 (kg/일)</th>
                <th className="py-2 text-right font-normal">주말 (kg/일)</th>
              </tr>
            </thead>
            <tbody>
              {s.beans.map((b) => (
                <tr key={b.bean} className="border-b border-border">
                  <td className="py-2.5 text-left">{BEAN_SHORT[b.bean] ?? b.bean}</td>
                  <td className="py-2.5 text-right">{b.weekday.kgPerDay.toFixed(1)}</td>
                  <td className="py-2.5 text-right">{b.weekend.kgPerDay.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </div>
      <p className="mb-0 mt-3 text-body">
        <Link href="/garden/bean-usage" className="text-muted-foreground underline underline-offset-2 hover:text-foreground">
          일별 보기 ›
        </Link>
      </p>
    </section>
  );
}
