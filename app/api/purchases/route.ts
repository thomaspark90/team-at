import { lotForNewPurchase } from '@/lib/garden/lots';
import { NextResponse } from 'next/server';
import { cleanBoardMemo, isInternal, needsPrice } from '@/lib/garden/gift';
import type { PurchaseRecord } from '@/lib/types';
import { purchaseRecords } from '@/lib/blob-records';
import { createClient } from '@/lib/supabase/server';
import { logActivity } from '@/lib/finance/activity';
import { normalize, computePricing, costPerCup, priceAtMult, DEFAULT_SETTINGS, PRICE_UNIT } from '@/lib/pricing';
import { requireGardenTab } from '@/lib/access/guard';
import { kakaoNotifyJobs } from '@/lib/kakao-notify';
import { topicEmails } from '@/lib/garden-notify-topics-server';
import { notifyGardenEvent } from '@/lib/notify';
import { APP_URL } from '@/lib/app-url';
import { confirmedEnFor } from '@/lib/garden/receive';
import { mergePriceLogs, priceChangeText, withPriceChange } from '@/lib/garden/price-log';
import { priceActor } from '@/lib/garden/price-actor';

// 같은 발주를 하루에 여러 번 저장(범위 확인 → 배수 책정)해도 기록이 한 건으로 정리되도록,
// 같은 원두·같은 매입가·같은 날(KST)은 append 대신 대체한다.
const kstDay = (iso: string) => new Date(new Date(iso).getTime() + 9 * 3600_000).toISOString().slice(0, 10);

export async function GET(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  {
    const denied = await requireGardenTab(supabase, user, ['pricing', 'saleprice', 'recipes', 'dashboard', 'beancard']);
    if (denied) return denied;
  }

  // 나비 배지용 경량 응답 — 판매가 미책정 건수만 (매 페이지 로드에 전체 레코드를 내리지 않게)
  if (new URL(req.url).searchParams.get('scope') === 'unpriced-count') {
    const count = (await purchaseRecords.readAll()).filter(needsPrice).length;
    return NextResponse.json({ count });
  }

  return NextResponse.json(await purchaseRecords.readAll());
}

// 발주 기록 추가: { bean, purchasePrice, settings, costPerCup, rangeLow, rangeHigh }
export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  {
    const denied = await requireGardenTab(supabase, user, 'pricing');
    if (denied) return denied;
  }

  const body = await req.json();

  // 서버 재계산 — 클라이언트가 보낸 costPerCup/range는 신뢰하지 않는다.
  // 산식이 어긋난 요청이 저장되면 발주 기록·대시보드 원가율까지 연쇄 오염된다.
  const purchasePrice = Number(body.purchasePrice);
  if (!Number.isFinite(purchasePrice) || purchasePrice <= 0) {
    return NextResponse.json({ error: '매입가가 올바르지 않습니다.' }, { status: 400 });
  }
  const settings = { ...DEFAULT_SETTINGS, ...(body.settings ?? {}) };
  if (!(settings.capacityG > 0 && settings.yieldRate > 0 && settings.doseG > 0)) {
    return NextResponse.json({ error: '판매가 산식 기준(용량·잔존율·투입량)이 올바르지 않습니다.' }, { status: 400 });
  }
  const pricing = computePricing(purchasePrice, settings);

  const record: PurchaseRecord = {
    // 같은 밀리초에 두 건이 저장되면 id 가 겹쳐 한쪽이 덮어써지므로 UUID 사용
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    bean: body.bean,
    beanEn: body.beanEn ? String(body.beanEn).trim() : undefined,
    roastery: body.roastery ? String(body.roastery).trim() : undefined,
    orderDate: body.orderDate ? String(body.orderDate) : undefined,
    // 로스팅 날짜는 발주 시점엔 모른다 — 수령 후 /api/purchases/receive 로 기재
    roastDate: body.roastDate ? String(body.roastDate) : undefined,
    staffName: body.staffName ? String(body.staffName).trim() : undefined,
    store: body.store === 'pangyo' || body.store === 'yangjae' ? body.store : undefined,
    tastingNotes: body.tastingNotes ? String(body.tastingNotes).trim() : undefined,
    boardMemo: cleanBoardMemo(body.boardMemo),
    gift: body.gift === true ? true : undefined,
    purchasePrice,
    settings,
    costPerCup: pricing.costPerCup,
    rangeLow: pricing.rangeLow,
    rangeHigh: pricing.rangeHigh,
    // 판매가 책정은 권한이 분리된 별도 동작(PATCH · saleprice 탭) — POST 로는 책정값을
    // 받지 않는다. 받으면 발주 권한만 가진 계정이 API 로 판매가를 정할 수 있게 된다.
    chosenMult: null,
    chosenPrice: null,
    createdBy: user.email ?? '',
  };
  // 같은 날 같은 원두·가격이라도 구매 용량이 다르면 별건 발주(500g/1kg) — 대체하지 않는다
  const dup = (r: PurchaseRecord) =>
    normalize(r.bean) === normalize(record.bean) &&
    r.purchasePrice === record.purchasePrice &&
    (r.settings?.capacityG ?? null) === (record.settings?.capacityG ?? null) &&
    kstDay(r.createdAt) === kstDay(record.createdAt);
  const allRecords = await purchaseRecords.readAll();
  const replaced = allRecords.filter(dup);
  // 발주분(lot) — 같은 원두를 다른 날 다시 발주하면 따로 센다(라인업 · 장부에 별도 줄, lib/garden/lots.ts).
  // 같은 날 재저장(대체)이면 대체되는 기록의 발주분을 그대로 이어받는다.
  {
    const lot = replaced.length > 0 ? replaced.at(-1)!.lot : lotForNewPurchase(allRecords, record);
    if (lot) record.lot = lot;
  }
  // 영문명 — 발주 때 적은 값은 임시다(수령 후 봉투 표기로 확정). 같은 원두에 확정된 영문명이 있으면
  // 그대로 이어받아 확정 상태로 저장한다. 발주자가 다른 표기를 적었으면 그 값을 임시로 두고 수령 때 다시 확정.
  {
    const confirmed = confirmedEnFor(allRecords, record.bean);
    if (confirmed && (!record.beanEn || record.beanEn === confirmed)) {
      record.beanEn = confirmed;
      record.beanEnConfirmed = { by: user.email ?? '', at: record.createdAt, note: '재발주 — 확정명 이어받음' };
    }
  }
  // 책정가 없이 재저장해도 이미 책정된 판매가는 잃지 않는다 — 단, 재저장으로 원가가
  // 바뀌었으면(예: VAT 포함 여부 정정) 옛 책정가는 새 원가와 모순이라 상속하지 않는다
  if (record.chosenPrice == null) {
    const priced = replaced.filter((r) => r.chosenPrice != null).at(-1);
    if (priced && Math.abs((priced.costPerCup ?? 0) - record.costPerCup) < 0.5) {
      record.chosenPrice = priced.chosenPrice;
      record.chosenMult = priced.chosenMult;
    }
    // 판매가 변경 기록은 새 기록으로 이어받는다 — 원가가 바뀌어 책정이 풀렸으면 그것도 한 줄 남긴다
    record.priceLog = mergePriceLogs(replaced);
    if (priced && record.chosenPrice == null) {
      record.priceLog = withPriceChange(record.priceLog, priced.chosenPrice, null, await priceActor(user), record.createdAt);
    }
  }
  await purchaseRecords.writeOne(record);
  for (const r of replaced) await purchaseRecords.deleteOne(r.id);
  // 대체된 기록의 카톡 발주 잡을 새 기록 id 로 이어붙인다 — 안 하면 [발주] 버튼이
  // 다시 활성화돼 같은 발주가 거래처 방에 중복 전송될 수 있다. 실패해도 저장은 막지 않는다.
  if (replaced.length > 0) {
    try {
      const replacedIds = new Set(replaced.map((r) => r.id));
      for (const job of await kakaoNotifyJobs.readAll()) {
        if (replacedIds.has(job.purchaseId)) await kakaoNotifyJobs.writeOne({ ...job, purchaseId: record.id });
      }
    } catch (e) {
      console.error('kakao job 재연결 실패:', e);
    }
  }
  await logActivity(
    supabase,
    user,
    '가든서비스 발주 기록',
    `${record.bean} · 매입 ${Number(record.purchasePrice).toLocaleString()}원` +
      (record.chosenPrice != null ? ` · 판매가 ${Number(record.chosenPrice).toLocaleString()}원` : '')
  );

  // 발주 → 판매가 책정 담당자 호출(권한 분리된 2단계 플로 연결). 책정 대기 건이 새로
  // 생겼을 때만 — 같은 날 재저장(대체)이나 책정가를 상속한 건은 제외해 중복 알림을 막는다.
  // 담당자 미지정이면 topicEmails 가 원두 알림 수신자로 폴백. 실패해도 발주 저장은 막지 않는다.
  if (record.chosenPrice == null && !isInternal(record) && replaced.length === 0) { // 내부 소진용(선물 포함)은 책정하지 않는다
    try {
      const won = (n: number) => `${Math.round(n).toLocaleString('ko-KR')}원`;
      const by = record.staffName ? `${record.staffName}님` : (user.email ?? '').split('@')[0];
      const salepriceUrl = `${APP_URL}/garden/saleprice`;
      await notifyGardenEvent(supabase, {
        emails: await topicEmails(supabase, 'salePriceRequest'),
        subject: `[판매가 책정 대기] ${record.bean}`,
        html: `
        <div style="font-family:sans-serif;font-size:14px;line-height:1.7">
          <p><strong>${record.bean}</strong>${record.roastery ? ` · ${record.roastery}` : ''} 발주가 저장됐어요. 판매가를 책정해 주세요.</p>
          <p>매입 ${won(record.purchasePrice)} · 잔당 재료비 ${won(record.costPerCup)} · 권장 판매 ${won(record.rangeLow)}~${won(record.rangeHigh)}</p>
          <p>발주: ${by}</p>
          <p><a href="${salepriceUrl}">판매가 설정 열기 →</a></p>
        </div>`,
        push: {
          title: `판매가 책정 대기 · ${record.bean}`,
          body: `재료비 ${won(record.costPerCup)} · 권장 ${won(record.rangeLow)}~${won(record.rangeHigh)} — ${by} 발주`,
          url: '/garden/saleprice',
        },
      });
    } catch (e) {
      console.error('saleprice request notify 실패:', e);
    }
  }
  // 원두카드 메일은 발주 때 보내지 않는다 — 원두를 받아 영문명을 확정한 뒤 [원두카드 요청하기]를
  // 누를 때만 나간다(/api/purchases/card-request, 2026-11-19 대표 결정).
  return NextResponse.json(record);
}

// 판매가 책정: { id, chosenMult } — 발주(POST)와 분리된 동작이라 saleprice 탭 권한만 허용.
// chosenMult: null 을 보내면 책정 해제. 판매가는 항상 서버 산식(당시 설정 스냅샷)으로 확정한다.
export async function PATCH(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  {
    const denied = await requireGardenTab(supabase, user, 'saleprice');
    if (denied) return denied;
  }

  const body = await req.json();
  const record = (await purchaseRecords.readAll()).find((r) => r.id === body.id);
  if (!record) return NextResponse.json({ error: '발주 기록을 찾을 수 없습니다.' }, { status: 404 });

  // 내부 소진용 전환 · 원두(봉투) 판매가 — { id, internal?: boolean, bagPrice?: number | null } (2026-12-10, lib/garden/gift.ts)
  // 판매용으로 되돌리면 선물 표시도 같이 푼다(선물은 내부 소진용의 한 종류). 책정해 둔 판매가는 건드리지 않는다
  if (typeof body.internal === 'boolean' || 'bagPrice' in body) {
    if (typeof body.internal === 'boolean') {
      record.internal = body.internal ? true : undefined;
      if (!body.internal) record.gift = undefined;
    }
    if ('bagPrice' in body) {
      const v = body.bagPrice == null || body.bagPrice === '' ? null : Number(body.bagPrice);
      if (v != null && (!Number.isFinite(v) || v <= 0 || v > 10_000_000)) {
        return NextResponse.json({ error: '원두 판매가가 올바르지 않습니다.' }, { status: 400 });
      }
      record.bagPrice = v == null ? undefined : Math.round(v);
    }
    await purchaseRecords.writeOne(record);
    await logActivity(
      supabase,
      user,
      '가든서비스 내부 소진용',
      [record.bean, typeof body.internal === 'boolean' && (body.internal ? '내부 소진용' : '판매용'), 'bagPrice' in body && `원두 판매가 ${record.bagPrice ?? '지움'}`]
        .filter(Boolean)
        .join(' · ')
    );
    return NextResponse.json(record);
  }

  // 미책정 목록에서 숨기기/다시 보이기 — 판매가는 건드리지 않는다 (기록 삭제 아님)
  if (typeof body.dismissed === 'boolean') {
    record.priceDismissed = body.dismissed ? { by: user.email ?? '', at: new Date().toISOString() } : undefined;
    await purchaseRecords.writeOne(record);
    await logActivity(supabase, user, '가든서비스 판매가 미책정 숨김', `${record.bean} · ${body.dismissed ? '숨김' : '다시 보이기'}`);
    return NextResponse.json(record);
  }

  const before = record.chosenPrice ?? null;
  if (body.chosenPrice != null) {
    // 판매가 직접 확정(500원 단위 후보 중 선택) — 배수는 판매가 ÷ 재료비 실제 배수로 기록
    const price = Number(body.chosenPrice);
    if (!Number.isFinite(price) || price <= 0 || price % PRICE_UNIT !== 0 || price > 1_000_000) {
      return NextResponse.json({ error: '판매가가 올바르지 않습니다.' }, { status: 400 });
    }
    const cost = costPerCup(record.purchasePrice, { ...DEFAULT_SETTINGS, ...record.settings });
    record.chosenPrice = price;
    record.chosenMult = cost > 0 ? Math.round((price / cost) * 100) / 100 : null;
  } else if (body.chosenMult == null) {
    record.chosenMult = null;
    record.chosenPrice = null;
  } else {
    const mult = Number(body.chosenMult);
    if (!Number.isFinite(mult) || mult < 1 || mult > 20) {
      return NextResponse.json({ error: '배수가 올바르지 않습니다.' }, { status: 400 });
    }
    record.chosenMult = mult;
    record.chosenPrice = priceAtMult(record.purchasePrice, mult, { ...DEFAULT_SETTINGS, ...record.settings });
  }
  // 누가 · 언제 · 얼마에서 얼마로 — 값이 실제로 바뀐 때만 기록 안에 남긴다(장부 펼침의 '변경 기록')
  if (before !== record.chosenPrice) {
    record.priceLog = withPriceChange(record.priceLog, before, record.chosenPrice, await priceActor(user), new Date().toISOString());
  }
  record.priceReview = undefined; // 담당자가 다시 책정했으니 되돌리기 요청은 처리된 것으로 간주
  await purchaseRecords.writeOne(record);
  await logActivity(
    supabase,
    user,
    '가든서비스 판매가 책정',
    `${record.bean} · 판매가 ${before === record.chosenPrice ? '변경 없음' : priceChangeText({ from: before, to: record.chosenPrice })}`
  );
  return NextResponse.json(record);
}

export async function DELETE(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  {
    const denied = await requireGardenTab(supabase, user, ['pricing', 'saleprice', 'recipes', 'dashboard']);
    if (denied) return denied;
  }

  const { id } = await req.json();
  const removed = await purchaseRecords.deleteOne(id);
  await logActivity(supabase, user, '가든서비스 발주 삭제', removed ? removed.bean : null);
  return NextResponse.json({ ok: true });
}
