import { createHmac, timingSafeEqual } from 'crypto';
import { STORES, type StoreId } from '@/lib/types';

// 공용 태블릿의 체크리스트 설정 잠금(2026-12-17 대표 지시) — 누구나 쓰는 기기에서 업무를 아무나 고치지 못하게.
// 매니저(지점 관리 담당) · 운영진이 자기 계정에서 휴대폰 뒷자리 4자리를 등록해 두고, 공용 기기에서 그 번호를 넣으면 10분 동안 열린다.
// 쓰는 동안은 계속 늘어나고, 10분 동안 아무것도 안 하면 다시 잠긴다. 번호는 해시로만 저장한다. DB · 쿠키를 모르는 순수 모듈.

export const MANAGE_PIN_RE = /^\d{4}$/;
export const UNLOCK_MINUTES = 10;
export const UNLOCK_MAX_FAILED = 5;
export const UNLOCK_LOCK_MINUTES = 10;
export const GRANT_COOKIE = 'cl_manage';
const UNLOCK_MS = UNLOCK_MINUTES * 60_000;

const mac = (secret: string, text: string) => createHmac('sha256', secret).update(text).digest('base64url');
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** 저장할 값 — 이메일을 섞어 같은 번호라도 사람마다 다르다 */
export const pinHash = (secret: string, email: string, pin: string) => mac(secret, `cl-pin:${email.toLowerCase()}:${pin}`);

/** 번호가 맞는 사람의 이메일. 없으면 null — 후보(그 지점 매니저 · 운영진) 안에서만 찾는다 */
export function matchPin(secret: string, pin: string, rows: { email: string; pin_hash: string }[]): string | null {
  let found: string | null = null;
  for (const r of rows) if (same(pinHash(secret, r.email, pin), r.pin_hash)) found ??= r.email; // 끝까지 돌아 걸린 시간으로 알 수 없게
  return found;
}

/** 열어 준 표식 — 이 계정 · 이 지점 · 끝나는 시각에 서명한다 */
export function signGrant(secret: string, userId: string, store: StoreId, now: number): string {
  const exp = now + UNLOCK_MS;
  return `${store}.${exp}.${mac(secret, `cl-grant:${userId}:${store}:${exp}`)}`;
}

/** 표식이 이 계정 것이고 아직 살아 있으면 지점과 끝나는 시각 */
export function readGrant(secret: string, value: string | undefined, userId: string, now: number): { store: StoreId; until: number } | null {
  const [store, expText, sig, ...rest] = (value ?? '').split('.');
  const exp = Number(expText);
  if (rest.length || !sig || !Number.isInteger(exp) || exp <= now || exp > now + UNLOCK_MS) return null;
  if (!STORES.some((s) => s.id === store)) return null;
  return same(sig, mac(secret, `cl-grant:${userId}:${store}:${exp}`)) ? { store: store as StoreId, until: exp } : null;
}

/** 틀린 뒤의 상태 — 5번째에 10분 잠그고 횟수는 비운다 */
export function afterFailure(failed: number, now: number): { failed: number; lockedUntil: number | null; left: number } {
  const next = failed + 1;
  return next >= UNLOCK_MAX_FAILED ? { failed: 0, lockedUntil: now + UNLOCK_LOCK_MINUTES * 60_000, left: 0 } : { failed: next, lockedUntil: null, left: UNLOCK_MAX_FAILED - next };
}
