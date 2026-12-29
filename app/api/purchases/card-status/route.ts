import { NextResponse } from 'next/server';
import { purchaseRecords } from '@/lib/blob-records';
import { createClient } from '@/lib/supabase/server';
import { serviceClient } from '@/lib/supabase/service';
import { requireGardenTab } from '@/lib/access/guard';
import { readGardenTopics } from '@/lib/garden-notify-topics-server';
import { staffNamesByEmail } from '@/lib/staff/directory';
import { callName, honorific } from '@/lib/staff/names';
import { cardStatusRows } from '@/lib/garden/card-status';

export const runtime = 'nodejs';

// 원두카드 요청 현황 — 발주 건별로 요청이 갔는지 · 누가 언제 눌렀는지 · 인쇄가 끝났는지 (lib/garden/card-status.ts).
// 읽기 전용. 발주 기록 조회(GET /api/purchases)와 같은 탭 권한이면 볼 수 있다 — 매입가 등 금액은 내보내지 않는다.
// 이메일은 화면에 그대로 보이지 않게 이름으로 바꾼다: 명부에 연결된 계정은 '진희님', 그 밖(지점 공용 계정 등)은 아이디.
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  {
    const denied = await requireGardenTab(supabase, user, ['pricing', 'saleprice', 'recipes', 'dashboard', 'beancard']);
    if (denied) return denied;
  }

  const [records, topics] = await Promise.all([purchaseRecords.readAll(), readGardenTopics()]);
  const rows = cardStatusRows(records);
  const assignees = topics.beanCard ?? [];

  const emails = Array.from(
    new Set([...assignees, ...rows.flatMap((r) => [r.requestedBy, r.doneBy])].filter((e): e is string => !!e).map((e) => e.toLowerCase()))
  );
  const svc = emails.length ? serviceClient() : null;
  const names = svc ? await staffNamesByEmail(svc, emails).catch(() => new Map<string, string>()) : new Map<string, string>();
  const label = (email: string | null) => {
    if (!email) return null;
    const name = names.get(email.toLowerCase());
    return name ? honorific(callName(name)) : email.split('@')[0];
  };

  return NextResponse.json({
    rows: rows.map((r) => ({ ...r, requestedBy: label(r.requestedBy), doneBy: label(r.doneBy) })),
    assignees: assignees.map((e) => label(e)),
  });
}
