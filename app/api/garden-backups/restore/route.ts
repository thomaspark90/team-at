import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { requireGardenTab } from '@/lib/access/guard';
import { brewFeedbackRecords, dripRecipeRecords, purchaseRecords } from '@/lib/blob-records';
import { isSnapshotPath, readSnapshot } from '@/lib/garden/snapshots';
import { restorePlan } from '@/lib/garden/snapshot-restore';
import { logActivity } from '@/lib/finance/activity';

export const maxDuration = 60;

// 백업에서 원두 하나 되살리기: { path, beanKey } — 지금 비어 있는 레시피 자리 · 없는 발주 · 없는 추출 평가만 채운다.
// 지금 있는 기록은 덮어쓰지 않는다(lib/garden/snapshot-restore.ts).
export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  {
    const denied = await requireGardenTab(supabase, user, 'recipes');
    if (denied) return denied;
  }
  const body = await req.json().catch(() => ({}));
  const beanKey = typeof body?.beanKey === 'string' ? body.beanKey : '';
  if (!isSnapshotPath(body?.path) || !beanKey) return NextResponse.json({ error: '백업·원두 정보가 올바르지 않습니다.' }, { status: 400 });
  const snap = await readSnapshot(body.path);
  if (!snap) return NextResponse.json({ error: '백업을 찾을 수 없습니다.' }, { status: 404 });

  const [recipes, purchases, feedback] = await Promise.all([
    dripRecipeRecords.readAll(),
    purchaseRecords.readAll(),
    brewFeedbackRecords.readAll(),
  ]);
  const plan = restorePlan(snap, beanKey, {
    recipes,
    purchaseIds: new Set(purchases.map((p) => p.id)),
    feedbackIds: new Set(feedback.map((f) => f.id)),
  });
  for (const r of plan.recipes) await dripRecipeRecords.writeOne(r);
  for (const p of plan.purchases) await purchaseRecords.writeOne(p);
  for (const f of plan.feedback) await brewFeedbackRecords.writeOne(f);
  const bean = plan.recipes[0]?.bean ?? plan.purchases[0]?.bean ?? plan.feedback[0]?.bean ?? beanKey;
  const counts = { recipes: plan.recipes.length, purchases: plan.purchases.length, feedback: plan.feedback.length };
  await logActivity(
    supabase,
    user,
    '가든서비스 필터커피 복구',
    `${bean} · 레시피 ${counts.recipes} · 발주 ${counts.purchases} · 평가 ${counts.feedback} (${snap.takenAt.slice(0, 10)} 백업)`
  );
  return NextResponse.json({ ok: true, bean, ...counts });
}
