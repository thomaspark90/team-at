import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { requireGardenTab } from '@/lib/access/guard';
import { brewFeedbackRecords, dripRecipeRecords, purchaseRecords } from '@/lib/blob-records';
import { isSnapshotPath, listSnapshots, readSnapshot, takeSnapshot } from '@/lib/garden/snapshots';
import { snapshotBeans } from '@/lib/garden/snapshot-restore';
import { logActivity } from '@/lib/finance/activity';

export const maxDuration = 60;

// 필터커피 타임머신 — GET: 백업 목록 · ?path= 이면 그 백업의 원두별 요약(지금 비어 있어 되살릴 수 있는 수)
// POST: 지금 백업(수동). 복구는 ./restore. 권한은 필터커피(recipes) 탭.
async function guard() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { denied: NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 }) };
  const denied = await requireGardenTab(supabase, user, 'recipes');
  return denied ? { denied } : { supabase, user };
}

export async function GET(req: Request) {
  const g = await guard();
  if (g.denied) return g.denied;
  const path = new URL(req.url).searchParams.get('path');
  if (!path) return NextResponse.json({ snapshots: await listSnapshots() });
  if (!isSnapshotPath(path)) return NextResponse.json({ error: '백업 경로가 올바르지 않습니다.' }, { status: 400 });
  const snap = await readSnapshot(path);
  if (!snap) return NextResponse.json({ error: '백업을 찾을 수 없습니다.' }, { status: 404 });
  const [recipes, purchases, feedback] = await Promise.all([
    dripRecipeRecords.readAll(),
    purchaseRecords.readAll(),
    brewFeedbackRecords.readAll(),
  ]);
  const beans = snapshotBeans(snap, {
    recipes,
    purchaseIds: new Set(purchases.map((p) => p.id)),
    feedbackIds: new Set(feedback.map((f) => f.id)),
  });
  return NextResponse.json({ takenAt: snap.takenAt, kind: snap.kind, note: snap.note ?? null, beans });
}

export async function POST() {
  const g = await guard();
  if (g.denied) return g.denied;
  const path = await takeSnapshot('manual');
  await logActivity(g.supabase, g.user, '가든서비스 필터커피 백업', path);
  return NextResponse.json({ ok: true, path });
}
