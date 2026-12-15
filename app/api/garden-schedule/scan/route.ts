import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { badRequest, isStore, requireScheduleEditor } from '@/lib/schedule/access';
import { extractSchedule } from '@/lib/schedule/image-scan';
import { fmtHm } from '@/lib/schedule/scan-match';
import { weekDays, weekStartOf } from '@/lib/schedule/time';
import { checkAiQuota } from '@/lib/access/rate-limit';
import { logActivity } from '@/lib/finance/activity';
import { archiveOriginal } from '@/lib/finance/original-archive';
import { isYmd } from '@/lib/teaching/kst';

export const runtime = 'nodejs';
export const maxDuration = 60;

const ACTION = '스케줄 이미지 AI 인식';

// POST form { file, store, weekStart } — 스케줄 이미지 판독 결과(entries)만 돌려준다. 저장은 확인 화면의 확정(/scan/apply).
export async function POST(req: Request) {
  const a = await requireScheduleEditor();
  if (a instanceof NextResponse) return a;
  const session = await createClient();
  const {
    data: { user },
  } = await session.auth.getUser();
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  const over = await checkAiQuota(session, user, ACTION);
  if (over) return over;
  const key = process.env.GEMINI_API_KEY;
  if (!key) return badRequest('GEMINI_API_KEY가 없어요.');

  const form = await req.formData();
  const file = form.get('file');
  const store = form.get('store');
  const weekStart = String(form.get('weekStart') ?? '');
  if (!isStore(store)) return badRequest('지점을 선택하세요.');
  if (!isYmd(weekStart)) return badRequest('주가 올바르지 않습니다.');
  if (!(file instanceof File)) return badRequest('이미지를 선택하세요.');
  if (!file.type.startsWith('image/')) return badRequest('이미지 파일만 올릴 수 있어요.');
  if (file.size > 8 * 1024 * 1024) return badRequest('8MB 이하 이미지만 올릴 수 있어요.');

  const days = weekDays(weekStartOf(weekStart));
  const [presetsRes, staffRes] = await Promise.all([
    a.svc.from('schedule_shift_presets').select('label, start_min, end_min').eq('store', store).order('position'),
    a.svc.from('schedule_staff').select('name').eq('active', true).order('name'),
  ]);
  const presets = (presetsRes.data ?? []).map((p) => ({ label: p.label as string, start: fmtHm(p.start_min)!, end: fmtHm(p.end_min)! }));
  const names = (staffRes.data ?? []).map((s) => s.name as string);

  try {
    const base64 = Buffer.from(await file.arrayBuffer()).toString('base64');
    const entries = await extractSchedule(base64, file.type, key, { days, presets, names });
    // 원본 보관 — 판독이 틀려도 사진은 남아 다시 볼 수 있게
    await archiveOriginal(session, user, file, { area: 'schedule-scan', store, note: `${days[0]} 주` });
    await logActivity(session, user, ACTION, `${store} ${days[0]} · ${entries.length}칸`);
    return NextResponse.json({ entries });
  } catch (e) {
    return badRequest(`이미지를 읽지 못했어요: ${(e as Error).message}`);
  }
}
