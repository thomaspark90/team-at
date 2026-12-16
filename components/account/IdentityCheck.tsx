'use client';

// 가입 승인 전 본인 확인란 — 직원 명부 · 설정의 승인 대기가 함께 쓴다. 체크해야 승인 버튼이 열린다.
// 상태 원(D5): 켜지면 파스텔 초록 + 검은 체크. 실제 체크박스는 투명하게 덮어 키보드 · 스크린리더가 그대로 쓴다.
export default function IdentityCheck({ name, checked, disabled, onChange }: { name: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="relative inline-flex min-h-10 cursor-pointer items-center gap-3 text-body">
      <input
        type="checkbox"
        aria-label={`${name}님 본인에게 확인했어요`}
        className="peer absolute inset-0 m-0 h-full w-full cursor-pointer opacity-0"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <i aria-hidden className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full peer-focus-visible:ring-2 peer-focus-visible:ring-foreground ${checked ? 'bg-tone-ok text-black' : 'ring-1 ring-inset ring-foreground/30'}`}>
        {checked && (
          <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 8.5 6.5 12 13 4.5" /></svg>
        )}
      </i>
      본인에게 확인했어요
    </label>
  );
}
