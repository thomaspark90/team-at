import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { notifyGardenEvent } from '@/lib/notify';

// 원두카드 요청은 메일이 실제로 접수됐을 때만 '전달됐어요'를 띄운다 — 그 판정(발송 결과)을 지킨다.
const db = (off: string[] = []) => {
  const result = { data: off.map((email) => ({ email, email_enabled: false })) };
  const q: Record<string, unknown> = { then: (ok: (v: unknown) => unknown) => Promise.resolve(result).then(ok) };
  for (const m of ['schema', 'from', 'select', 'in', 'eq', 'delete']) q[m] = () => q;
  return q as unknown as SupabaseClient;
};
const n = { emails: ['a@x.com', 'b@x.com'], subject: 's', html: 'h', push: { title: 't', body: 'b', url: '/' } };

describe('notifyGardenEvent 메일 결과', () => {
  beforeEach(() => {
    vi.stubEnv('RESEND_API_KEY', 'test');
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('접수되면 sent — 이메일 알림을 끈 사람은 받은 목록에서 빠진다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })));
    expect(await notifyGardenEvent(db(['b@x.com']), n)).toEqual({ mail: 'sent', mailTo: ['a@x.com'] });
  });
  it('메일 서비스가 거절하면 failed', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('no', { status: 422 })));
    expect((await notifyGardenEvent(db(), n)).mail).toBe('failed');
  });
  it('네트워크 오류도 throw 하지 않고 failed', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('down'); }));
    expect((await notifyGardenEvent(db(), n)).mail).toBe('failed');
  });
  it('모두 이메일 알림을 껐으면 off', async () => {
    vi.stubGlobal('fetch', vi.fn());
    expect((await notifyGardenEvent(db(n.emails), n)).mail).toBe('off');
    expect(fetch).not.toHaveBeenCalled();
  });
});
