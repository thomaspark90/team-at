import { describe, expect, it } from 'vitest';
import { judgeIngest } from '@/lib/ingest-health';

const now = Date.parse('2026-12-16T10:00:00+09:00');
const failed = { pipeline: 'reviews' as const, lastSuccessAt: '2026-10-31T11:00:00Z', lastFailureAt: '2026-12-16T02:00:00Z', lastFailureReason: '수집기 오류' };

describe('자동 수집 상태', () => {
  it('일부러 멈춘 수집은 실패 · 지연이 아니라 중단이다', () => {
    expect(judgeIngest(failed, now, { reviews: '2026-12-16' })).toEqual({ status: 'paused', note: '2026-12-16부터 멈춰 둠' });
  });
  it('멈추지 않은 수집은 전처럼 실패 · 지연을 알린다', () => {
    expect(judgeIngest(failed, now, {}).status).toBe('failed');
    expect(judgeIngest({ pipeline: 'naverpay', lastSuccessAt: '2026-11-27T01:32:00Z' }, now, { reviews: '2026-12-16' })).toMatchObject({ status: 'late', note: '18일 무소식' });
  });
});
