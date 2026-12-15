// 고르기 동그라미 — 체크 화면의 완료 동그라미와 같은 모양. 설정 화면의 여러 개 고르기에서 쓴다.
export default function CheckDot({ on, className = '' }: { on: boolean; className?: string }) {
  return (
    <span aria-hidden className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-caption ${on ? 'bg-foreground text-background' : 'ring-1 ring-inset ring-muted-foreground/40'} ${className}`}>
      {on ? '✓' : ''}
    </span>
  );
}
