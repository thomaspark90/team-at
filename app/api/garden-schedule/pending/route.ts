import { NextResponse } from 'next/server';
import { dbError, requireScheduleActor } from '@/lib/schedule/access';
import { NO_PENDING, type PeoplePending } from '@/lib/schedule/people';

export const runtime = 'nodejs';

// 인사 메뉴의 처리할 신청 수 — 가입 신청 · 연차 신청 · 교대 요청 · 추가근무 확인 · 월말 확인에서 다른 점이 있다는 답. 운영진이 아니면 세지 않고 editor: false 만 알린다(탭을 감추는 데 쓴다). 누구에게나 me(이 계정의 직원 id)를 함께 준다.
export async function GET() {
  const a = await requireScheduleActor();
  if (a instanceof NextResponse) return a;
  // 이 계정의 직원 id — 이름이 아니라 명부의 연결 값으로만 잇는다(lib/checklist/access 와 같은 규칙)
  const mine = await a.svc.from('schedule_staff').select('id').eq('user_id', a.userId).maybeSingle();
  const me = mine.data ? Number(mine.data.id) : null;
  if (!a.editor) return NextResponse.json({ ...NO_PENDING, me });
  const count = (table: string) => a.svc.from(table).select('*', { count: 'exact', head: true }).eq('status', 'pending');
  const [signups, leaves, swaps, adjusts, checks] = await Promise.all([count('profiles'), count('leave_requests'), count('schedule_swap_requests'), count('schedule_adjustments'), a.svc.from('schedule_month_checks').select('*', { count: 'exact', head: true }).eq('answer', 'differs')]);
  const failed = signups.error ?? leaves.error ?? swaps.error ?? adjusts.error ?? checks.error;
  if (failed) return dbError(failed);
  const body: PeoplePending = { editor: true, signups: signups.count ?? 0, leaves: leaves.count ?? 0, swaps: swaps.count ?? 0, adjusts: adjusts.count ?? 0, checks: checks.count ?? 0, me };
  return NextResponse.json(body);
}
