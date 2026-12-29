import { describe, expect, it } from 'vitest';
import { isBlockedWhileViewing, parseViewAs, serializeViewAs } from '@/lib/access/view-as';

const target = { id: '3f2c1a50-1111-4222-8333-444455556666', email: 'someone@team-at.space', name: '아무개' };

describe('직원 화면으로 보기', () => {
  it('쿠키 값은 넣은 그대로 읽힌다', () => {
    expect(parseViewAs(serializeViewAs(target))).toEqual(target);
  });
  it('모양이 맞지 않으면 보기 모드가 아니다', () => {
    expect(parseViewAs(undefined)).toBeNull();
    expect(parseViewAs('')).toBeNull();
    expect(parseViewAs('not-json')).toBeNull();
    expect(parseViewAs(encodeURIComponent(JSON.stringify({ id: 'x', email: 'a@b.c' })))).toBeNull();
    expect(parseViewAs(encodeURIComponent(JSON.stringify({ id: target.id, email: 'no-at' })))).toBeNull();
  });
  it('보는 동안 저장하는 API 는 모두 막고, 조회와 끝내기만 둔다', () => {
    expect(isBlockedWhileViewing('POST', '/api/garden-checklist/check')).toBe(true);
    expect(isBlockedWhileViewing('PATCH', '/api/garden-board')).toBe(true);
    expect(isBlockedWhileViewing('DELETE', '/api/garden-schedule/cell')).toBe(true);
    expect(isBlockedWhileViewing('GET', '/api/garden-board')).toBe(false);
    expect(isBlockedWhileViewing('DELETE', '/api/view-as')).toBe(false);
    expect(isBlockedWhileViewing('POST', '/api/view-as')).toBe(false);
    expect(isBlockedWhileViewing('GET', '/garden')).toBe(false);
  });
});
