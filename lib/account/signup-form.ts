import { STORES, type StoreId } from '@/lib/types';

// 가입 신청 입력 검사 — 화면이 틀린 칸 바로 아래에 보여 줄 문구. 서버(api/simple-signup)도 같은 규칙으로 다시 막는다.
const NAME = /^(?=.{2,12}$)[가-힣a-zA-Z]+(?: [가-힣a-zA-Z]+)*$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type SignupInput = { name: string; store: StoreId | null; pin: string; confirm: string; email: string };

export const nameProblem = (name: string) => (NAME.test(name.trim().replace(/\s+/g, ' ')) ? null : '성을 포함해 한글이나 영문 2~12자로 적어 주세요.');
export const pinProblem = (pin: string) =>
  pin.length === 6 && (/^(\d)\1{5}$/.test(pin) || pin === '123456' || pin === '654321') ? '너무 단순해요. 다른 숫자로 정해 주세요.' : null;
export const confirmProblem = (pin: string, confirm: string) => (confirm.length === 6 && pin !== confirm ? '비밀번호가 서로 달라요.' : null);
export const emailProblem = (email: string) => (!email.trim() || EMAIL.test(email.trim()) ? null : '이메일 형식이 맞지 않아요.');

export const signupReady = (i: SignupInput) =>
  !!i.store && !nameProblem(i.name) && i.pin.length === 6 && !pinProblem(i.pin) && i.pin === i.confirm && !emailProblem(i.email);

/** 승인 화면에 미리 골라 둘 지점 — 승인자가 고른 값 › 신청자가 고른 지점 › 명부의 기본 지점 */
export const approvalStore = (s: { requestedStore: StoreId | null; homeStore: StoreId | null }, picked?: StoreId): StoreId | null =>
  picked ?? s.requestedStore ?? s.homeStore;

/** 승인할 지점들 — 주로 근무하는 지점이 맨 앞, 다른 지점에서도 근무하면 그 뒤 */
export const approvalStores = (primary: StoreId, both: boolean): StoreId[] => [primary, ...(both ? STORES.map((x) => x.id).filter((id) => id !== primary) : [])];

/** 신청자가 고른 지점이 명부와 다른가 — 사칭·착오를 알아챌 단서라 승인 화면에 보여 준다 */
export const storeMismatch = (s: { requestedStore: StoreId | null; homeStore: StoreId | null }) =>
  !!s.requestedStore && !!s.homeStore && s.requestedStore !== s.homeStore;
