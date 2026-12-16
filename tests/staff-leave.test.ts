import { describe, expect, it } from 'vitest';
import { GET } from '@/app/api/schedule-link/leave/route';

describe('직원 링크의 연차', () => {
  it('링크만으로는 이름 목록도 연차도 볼 수 없다', async () => {
    for (const q of ['?token=x', '?token=x&staffId=1']) {
      const r = await GET(new Request(`http://localhost/api/schedule-link/leave${q}`));
      expect(r.status).toBe(403);
      expect(Object.keys(await r.json())).toEqual(['error']);
    }
  });
});
