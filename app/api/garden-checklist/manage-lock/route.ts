import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { badRequest, dbError, forbid, grantCookie, requireChecklistActor, type ChecklistActor } from '@/lib/checklist/access';
import { afterFailure, GRANT_COOKIE, MANAGE_PIN_RE, matchPin, pinHash, signGrant, UNLOCK_MINUTES } from '@/lib/checklist/manage-lock';
import { isOwner } from '@/lib/finance/access';
import { logActivity } from '@/lib/finance/activity';
import { STORES, type StoreId } from '@/lib/types';

export const runtime = 'nodejs';

// 공용 태블릿의 체크리스트 설정 잠금(2026-12-17) — 규칙은 lib/checklist/manage-lock.ts, 판정은 access.ts.
// GET: 이 계정의 상태 { device, locked, until, anyPin } 또는 { device: false, canRegister, pinSet }
// POST { action: 'unlock', pin } 공용 기기에서 열기 · 'extend' 쓰는 동안 늘리기 · 'lock' 잠그기 · 'setPin', pin 매니저 · 운영진이 자기 번호 등록

const secretOf = () => process.env.SIMPLE_LOGIN_PEPPER ?? '';
const label = (store: StoreId) => STORES.find((s) => s.id === store)?.label ?? store;

/** 그 지점 설정을 열 수 있는 사람들이 등록한 번호 — 관리 담당 · 운영진 · 대표. 공용 기기 계정은 뺀다 */
async function pinsFor(a: ChecklistActor, store: StoreId) {
  const [pins, managers, editors, devices] = await Promise.all([
    a.svc.from('checklist_manage_pins').select('email, pin_hash'),
    a.svc.from('checklist_managers').select('email').eq('store', store),
    a.svc.from('schedule_editors').select('email'),
    a.svc.from('checklist_devices').select('email'),
  ]);
  const bad = pins.error ?? managers.error ?? editors.error ?? devices.error;
  if (bad) throw new Error(bad.message);
  const emails = (r: { data: unknown }) => new Set(((r.data ?? []) as { email: string }[]).map((x) => x.email.toLowerCase()));
  const allowed = new Set(Array.from(emails(managers)).concat(Array.from(emails(editors))));
  const shared = emails(devices);
  return ((pins.data ?? []) as { email: string; pin_hash: string }[]).filter((p) => !shared.has(p.email.toLowerCase()) && (allowed.has(p.email.toLowerCase()) || isOwner(p.email)));
}

async function status(a: ChecklistActor) {
  const store = a.deviceStores[0];
  if (!store) {
    const canRegister = a.canManageItems;
    const { data, error } = canRegister ? await a.svc.from('checklist_manage_pins').select('email').eq('email', a.email).maybeSingle() : { data: null, error: null };
    if (error) throw new Error(error.message);
    return { device: false, canRegister, pinSet: !!data };
  }
  const locked = a.lockedStores.includes(store);
  return { device: true, store, locked, until: a.unlockedUntil, minutes: UNLOCK_MINUTES, anyPin: locked ? (await pinsFor(a, store)).length > 0 : true };
}

export async function GET() {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  try {
    return NextResponse.json(await status(a));
  } catch (e) {
    return dbError(e as Error);
  }
}

export async function POST(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const b = await req.json().catch(() => ({}));
  const secret = secretOf();
  if (!secret) return NextResponse.json({ error: '서버 설정 누락' }, { status: 500 });
  const jar = await cookies();
  const store = a.deviceStores[0];
  try {
    if (b?.action === 'setPin') {
      if (store) return forbid('공용 기기에서는 등록할 수 없습니다. 자기 휴대폰에서 등록해 주세요.');
      if (!a.canManageItems) return forbid('체크리스트 관리 담당만 등록할 수 있습니다.');
      if (!MANAGE_PIN_RE.test(String(b.pin ?? ''))) return badRequest('숫자 4자리를 넣어 주세요.');
      const { error } = await a.svc.from('checklist_manage_pins').upsert({ email: a.email, pin_hash: pinHash(secret, a.email, String(b.pin)), updated_at: new Date().toISOString() }, { onConflict: 'email' });
      if (error) return dbError(error);
      await logActivity(a.svc, { id: a.userId, email: a.email }, '체크리스트 공용 태블릿 번호 등록');
      return NextResponse.json(await status(a));
    }
    if (!store) return forbid('공용 기기에서만 씁니다.');
    if (b?.action === 'lock') {
      jar.delete(GRANT_COOKIE);
      return NextResponse.json({ device: true, store, locked: true, until: null, minutes: UNLOCK_MINUTES, anyPin: true });
    }
    if (b?.action === 'extend') {
      if (a.lockedStores.includes(store)) return NextResponse.json({ error: '다시 잠겼습니다. 4자리를 넣어 주세요.', locked: true }, { status: 403 });
      jar.set(grantCookie(signGrant(secret, a.userId, store, Date.now())));
      return NextResponse.json({ device: true, store, locked: false, until: Date.now() + UNLOCK_MINUTES * 60_000, minutes: UNLOCK_MINUTES, anyPin: true });
    }
    if (b?.action !== 'unlock') return badRequest('알 수 없는 요청입니다.');
    if (!MANAGE_PIN_RE.test(String(b.pin ?? ''))) return badRequest('숫자 4자리를 넣어 주세요.');

    const device = a.svc.from('checklist_devices');
    const { data: row, error } = await device.select('unlock_failed, unlock_locked_until').eq('email', a.email).eq('store', store).maybeSingle();
    if (error) return dbError(error);
    const now = Date.now();
    const lockedUntil = row?.unlock_locked_until ? new Date(row.unlock_locked_until).getTime() : 0;
    if (lockedUntil > now) return NextResponse.json({ error: `여러 번 틀려 잠시 막았습니다. ${Math.ceil((lockedUntil - now) / 60_000)}분 뒤에 다시 해 주세요.` }, { status: 429 });

    const who = matchPin(secret, String(b.pin), await pinsFor(a, store));
    const mark = (patch: Record<string, unknown>) => a.svc.from('checklist_devices').update(patch).eq('email', a.email).eq('store', store);
    if (!who) {
      const next = afterFailure(Number(row?.unlock_failed ?? 0), now);
      const { error: e } = await mark({ unlock_failed: next.failed, unlock_locked_until: next.lockedUntil ? new Date(next.lockedUntil).toISOString() : null });
      if (e) return dbError(e);
      return NextResponse.json({ error: next.lockedUntil ? '5번 틀려 10분 동안 막았습니다.' : `번호가 맞지 않습니다. ${next.left}번 더 틀리면 10분 동안 막힙니다.` }, { status: next.lockedUntil ? 429 : 403 });
    }
    const { error: e } = await mark({ unlock_failed: 0, unlock_locked_until: null });
    if (e) return dbError(e);
    jar.set(grantCookie(signGrant(secret, a.userId, store, now)));
    await logActivity(a.svc, { id: a.userId, email: a.email }, '체크리스트 공용 태블릿 설정 열기', `${label(store)} · ${who}`);
    return NextResponse.json({ device: true, store, locked: false, until: now + UNLOCK_MINUTES * 60_000, minutes: UNLOCK_MINUTES, anyPin: true });
  } catch (e) {
    return dbError(e as Error);
  }
}
