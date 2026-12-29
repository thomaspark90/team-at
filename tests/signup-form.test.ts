import { describe, expect, it } from 'vitest';
import { approvalStore, approvalStores, confirmProblem, emailProblem, nameProblem, pinProblem, signupReady, storeMismatch } from '@/lib/account/signup-form';

const ok = { name: '홍길동', store: 'pangyo' as const, pin: '482915', confirm: '482915', email: '' };

describe('가입 신청 입력 검사', () => {
  it('다 맞으면 신청할 수 있다(이메일은 비워도 된다)', () => {
    expect(signupReady(ok)).toBe(true);
    expect(signupReady({ ...ok, email: 'a@example.com' })).toBe(true);
  });
  it('지점을 고르지 않으면 신청할 수 없다', () => expect(signupReady({ ...ok, store: null })).toBe(false));
  it('틀린 칸마다 문구가 있다', () => {
    expect(nameProblem('홍')).toBeTruthy();
    expect(nameProblem('홍길동1')).toBeTruthy();
    expect(pinProblem('111111')).toBeTruthy();
    expect(pinProblem('123456')).toBeTruthy();
    expect(confirmProblem('482915', '482916')).toBeTruthy();
    expect(emailProblem('abc')).toBeTruthy();
    for (const bad of [{ name: '홍' }, { pin: '111111', confirm: '111111' }, { confirm: '482916' }, { email: 'abc' }]) expect(signupReady({ ...ok, ...bad })).toBe(false);
  });
  it('다 누르기 전에는 틀렸다고 하지 않는다', () => {
    expect(pinProblem('1111')).toBeNull();
    expect(confirmProblem('482915', '48')).toBeNull();
  });
});

describe('승인 화면 지점', () => {
  it('승인자 › 신청자 › 명부 순서로 고른다', () => {
    expect(approvalStore({ requestedStore: 'pangyo', homeStore: 'yangjae' }, 'yangjae')).toBe('yangjae');
    expect(approvalStore({ requestedStore: 'pangyo', homeStore: 'yangjae' })).toBe('pangyo');
    expect(approvalStore({ requestedStore: null, homeStore: 'yangjae' })).toBe('yangjae');
    expect(approvalStore({ requestedStore: null, homeStore: null })).toBeNull();
  });
  it('주로 근무하는 지점이 맨 앞에 온다', () => {
    expect(approvalStores('pangyo', false)).toEqual(['pangyo']);
    expect(approvalStores('pangyo', true)).toEqual(['pangyo', 'yangjae']);
    expect(approvalStores('yangjae', true)).toEqual(['yangjae', 'pangyo']);
  });
  it('신청 지점과 명부가 다를 때만 알린다', () => {
    expect(storeMismatch({ requestedStore: 'pangyo', homeStore: 'yangjae' })).toBe(true);
    expect(storeMismatch({ requestedStore: 'pangyo', homeStore: 'pangyo' })).toBe(false);
    expect(storeMismatch({ requestedStore: null, homeStore: 'pangyo' })).toBe(false);
  });
});
