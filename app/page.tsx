import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { isAllowedUser } from '@/lib/finance/access';
import SimpleLoginForm from '@/components/SimpleLoginForm';

export default async function LandingPage({ searchParams }: { searchParams: { denied?: string } }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  // 팀 도메인/대표 외에 설정에서 등록한 외부 이메일도 허용 — 미들웨어·콜백과 같은 판정
  const userAllowed = !!user && (await isAllowedUser(supabase, user.email));
  const denied = searchParams.denied === '1' || (!!user && !userAllowed);
  // denied=1 로 되돌아온 경우엔 자동 이동하지 않는다 — 접근 권한이 하나도 없는 계정이
  // 여기서 다시 /garden 으로 튀면 미들웨어와 무한히 왕복해 아무 화면도 못 연다.
  // 로그인하면 모두 가든 작업 보드로 (2026-11-19 대표 지시) — 가든 권한이 없으면 미들웨어가 허용된 첫 화면으로 보낸다
  if (userAllowed && !denied) redirect('/garden');

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[408px] flex-col bg-background px-6 text-foreground">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo-team-at.png" alt="TEAM at" className="mx-auto mb-16 mt-28 h-auto w-[150px] dark:invert" />
      {denied && (
        <p className="ta-error mb-7 mt-0 text-body">
          <b>@team-at.space</b> 팀 계정 또는 등록된 이메일만 이용할 수 있어요. 관리자에게 이메일 등록을 요청하세요.
        </p>
      )}
      <SimpleLoginForm />
      <a href="/install" className="mt-5 inline-flex h-10 items-center self-start text-caption text-muted-foreground hover:text-foreground">
        앱 설치하는 방법 ›
      </a>
    </main>
  );
}
