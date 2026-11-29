import { waitUntil } from '@vercel/functions';

// 응답을 기다리게 하지 않아도 되는 뒷일(활동 기록·메일·푸시 알림)을 응답과 따로 돌린다.
// 일은 부르는 즉시 시작하고, Vercel 에는 "이 일이 끝날 때까지 함수를 살려 둬라"(waitUntil)만 알린다 —
// 그냥 await 를 빼기만 하면 응답 직후 함수가 멈춰 알림이 유실될 수 있다.
// ⚠️ 화면이 곧바로 다시 읽는 데이터 저장은 여기 넣지 말 것(순서가 뒤바뀐다) — 기록·알림 전용.
export function afterResponse(label: string, task: () => Promise<unknown>): void {
  const p = task().catch((e) => console.error(`[after-response] ${label} 실패:`, e));
  try {
    waitUntil(p);
  } catch {
    // Vercel 밖(로컬 개발)에서는 프로세스가 계속 살아 있어 그대로 끝까지 돈다
  }
}
