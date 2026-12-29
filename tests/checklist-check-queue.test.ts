import { describe, expect, it, vi } from 'vitest';
import { CheckQueue, draftCheck, overlayCards, type CheckJob, type SaveResult } from '@/lib/checklist/check-queue';
import type { ChecklistCard } from '@/lib/checklist/types';

const ref = { store: 'pangyo' as const, date: '2026-12-16', shiftType: 'open' };
const card = { ...ref, checks: [] } as unknown as ChecklistCard;
const job = (itemId: number, done = true): CheckJob => ({ card: ref, itemId, check: done ? draftCheck(itemId, '홍길동', new Date(0)) : null });

/** 저장을 손으로 끝내는 서버 */
function setup() {
  const sent: { job: CheckJob; done: (r: SaveResult) => void }[] = [];
  let pending: CheckJob[] = [];
  const on = { change: (p: CheckJob[]) => void (pending = p), saved: vi.fn(), failed: vi.fn() };
  const queue = new CheckQueue((j) => new Promise((done) => sent.push({ job: j, done })), on);
  const ok = (i: number) => sent[i].done({ ok: true, check: sent[i].job.check });
  return { queue, sent, on, ok, shown: () => overlayCards([card], pending)[0].checks.map((c) => c.itemId), settle: () => new Promise((r) => setTimeout(r)) };
}

describe('체크 즉시 반영', () => {
  it('저장이 끝나기 전에 바로 보인다', () => {
    const t = setup();
    t.queue.push(job(1));
    expect(t.shown()).toEqual([1]);
    expect(t.on.saved).not.toHaveBeenCalled();
  });

  it('여러 업무를 연달아 누르면 하나도 빠지지 않고 동시에 저장한다', () => {
    const t = setup();
    [1, 2, 3].forEach((i) => t.queue.push(job(i)));
    expect(t.shown()).toEqual([1, 2, 3]);
    expect(t.sent.map((s) => s.job.itemId)).toEqual([1, 2, 3]);
  });

  it('같은 업무를 저장 중에 다시 누르면 앞 저장이 끝난 뒤 마지막 상태만 보낸다', async () => {
    const t = setup();
    t.queue.push(job(1));
    t.queue.push(job(1, false));
    t.queue.push(job(1));
    t.queue.push(job(1, false));
    expect(t.shown()).toEqual([]);
    expect(t.sent).toHaveLength(1);
    t.ok(0);
    await t.settle();
    expect(t.sent).toHaveLength(2);
    expect(t.sent[1].job.check).toBeNull();
    t.ok(1);
    await t.settle();
    expect(t.on.saved).toHaveBeenLastCalledWith(expect.anything(), null);
  });

  it('저장하지 못하면 그 업무만 되돌리고 알린다', async () => {
    const t = setup();
    t.queue.push(job(1));
    t.queue.push(job(2));
    t.sent[0].done({ ok: false, error: '기한이 지났습니다.' });
    await t.settle();
    expect(t.shown()).toEqual([2]);
    expect(t.on.failed).toHaveBeenCalledWith(expect.objectContaining({ itemId: 1 }), '기한이 지났습니다.');
  });

  it('제출은 저장 중인 체크가 끝날 때까지 기다리고, 실패가 있으면 알려 준다', async () => {
    const t = setup();
    t.queue.push(job(1));
    t.queue.push(job(2));
    let result: boolean | null = null;
    void t.queue.flush(ref).then((r) => (result = r));
    t.ok(0);
    await t.settle();
    expect(result).toBeNull();
    t.sent[1].done({ ok: false, error: 'x' });
    await t.settle();
    expect(result).toBe(false);
    expect(await t.queue.flush(ref)).toBe(true);
  });
});
