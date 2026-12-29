import type { ChecklistCard, ChecklistCheck } from './types';

// 체크 즉시 반영(2026-12-16) — 누르면 화면에 먼저 보이고 저장은 뒤에서 한다. 화면(React)을 모르는 순수 모듈.
// 업무마다 줄을 하나씩 세운다: 서로 다른 업무는 동시에 저장하고, 같은 업무를 연달아 누르면 앞 저장이 끝난 뒤 마지막 상태만 보낸다.
// 서버에서 온 하루치 위에 아직 저장 중인 것만 덧씌우므로, 30초마다 오는 조회가 방금 한 체크를 지우지 않는다.

type CardRef = Pick<ChecklistCard, 'store' | 'date' | 'shiftType'>;
export interface CheckJob {
  card: CardRef;
  itemId: number;
  check: ChecklistCheck | null; // 화면에 먼저 보일 모습. null = 체크 취소
  staffId?: number; // 공용 기기에서 고른 사람 — 누른 순간의 사람으로 남긴다
}
export type SaveResult = { ok: true; check: ChecklistCheck | null } | { ok: false; error: string };
interface Entry {
  job: CheckJob;
  finished: Promise<boolean>;
}

export const cardKey = (c: CardRef) => `${c.store}|${c.date}|${c.shiftType}`;
const jobKey = (c: CardRef, itemId: number) => `${cardKey(c)}|${itemId}`;

/** 저장 전에 보일 체크 — 저장되면 서버가 준 값으로 바뀐다 */
export const draftCheck = (itemId: number, doneByName: string, now: Date): ChecklistCheck => ({
  id: 0,
  itemId,
  status: 'done',
  skipReason: null,
  hasPhoto: false,
  photoExpired: false,
  photoTakenAt: null,
  doneByName,
  doneAt: now.toISOString(),
});

/** 장에 체크 하나를 넣거나 뺀다 */
export const withCheck = (card: ChecklistCard, itemId: number, check: ChecklistCheck | null): ChecklistCard => ({
  ...card,
  checks: [...card.checks.filter((c) => c.itemId !== itemId), ...(check ? [check] : [])],
});

/** 저장 중인 체크를 덧씌운 장들 */
export const overlayCards = (cards: ChecklistCard[], pending: CheckJob[]): ChecklistCard[] =>
  pending.length === 0 ? cards : cards.map((c) => pending.filter((j) => cardKey(j.card) === cardKey(c)).reduce((cur, j) => withCheck(cur, j.itemId, j.check), c));

export class CheckQueue {
  private entries = new Map<string, Entry>();

  constructor(
    private send: (job: CheckJob) => Promise<SaveResult>,
    private on: {
      change: (pending: CheckJob[]) => void;
      saved: (job: CheckJob, check: ChecklistCheck | null) => void;
      failed: (job: CheckJob, error: string) => void;
    },
  ) {}

  push(job: CheckJob): void {
    const key = jobKey(job.card, job.itemId);
    const running = this.entries.get(key);
    if (running) running.job = job;
    else {
      const entry: Entry = { job, finished: Promise.resolve(true) };
      this.entries.set(key, entry);
      entry.finished = this.run(key, entry);
    }
    this.emit();
  }

  /** 이 장에서 저장 중인 것이 모두 끝날 때까지 기다린다. 하나라도 실패하면 false */
  async flush(card: CardRef): Promise<boolean> {
    const mine = Array.from(this.entries.entries()).filter(([k]) => k.startsWith(`${cardKey(card)}|`));
    return (await Promise.all(mine.map(([, e]) => e.finished))).every(Boolean);
  }

  private async run(key: string, entry: Entry): Promise<boolean> {
    for (;;) {
      const job = entry.job;
      const r = await this.send(job).catch((): SaveResult => ({ ok: false, error: '저장하지 못했습니다.' }));
      if (entry.job !== job) {
        // 저장하는 사이 다시 눌렀다 — 여기까지 저장된 것을 기록해 두고(뒤 저장이 실패하면 이 모습으로 돌아간다) 마지막 상태를 보낸다
        if (r.ok) this.on.saved(job, r.check);
        continue;
      }
      this.entries.delete(key);
      if (r.ok) this.on.saved(job, r.check);
      else this.on.failed(job, r.error);
      this.emit();
      return r.ok;
    }
  }

  private emit() {
    this.on.change(Array.from(this.entries.values(), (e) => e.job));
  }
}
