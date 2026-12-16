'use client';

import CheckRow from '@/components/ui/CheckRow';

// 가입 승인 전 본인 확인란 — 직원 명부 · 설정의 승인 대기가 함께 쓴다. 체크해야 승인 버튼이 열린다.
export default function IdentityCheck({ name, ...row }: { name: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return <CheckRow label="본인에게 확인했어요" ariaLabel={`${name}님 본인에게 확인했어요`} {...row} />;
}
