// 메뉴 원가 화면이 서버에 보내는 통로 — MenuCostManager 가 만들어 아래로 내려 준다.
// 성공하면 응답 본문, 실패하면 null(오류 문구는 Manager 가 화면 위에 띄운다). 성공 뒤에는 전체를 다시 불러온다.
export type Send = (path: string, method: 'POST' | 'PATCH', body: Record<string, unknown>) => Promise<Record<string, unknown> | null>;
export const API = '/api/garden-menu-cost';
