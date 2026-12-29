// 가입 승인 전 본인 확인 — 공개 가입이라 누구나 직원 이름으로 신청할 수 있다(명부와 이름이 같아도 본인이라는 뜻은 아니다).
// 승인 API 두 곳(직원 명부 · 설정)이 함께 쓴다. 화면 확인란만으로 끝내지 않고 서버에서도 막는다.
export const IDENTITY_REQUIRED = '본인에게 직접 확인한 뒤 확인란에 체크해 주세요.';

export const identityConfirmed = (body: unknown): boolean =>
  !!body && typeof body === 'object' && (body as { identityConfirmed?: unknown }).identityConfirmed === true;
