import type { Metadata } from 'next';
import SignupForm from '@/components/account/SignupForm';

// 간편 계정 가입 신청 — 로그인 없이 여는 공개 화면. 승인 전에는 로그인이 막혀 있다(api/simple-signup).
export const metadata: Metadata = { title: '가입 신청' };

export default function SignupPage() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-[408px] bg-background px-6 py-8 text-foreground sm:py-16">
      <SignupForm />
    </main>
  );
}
