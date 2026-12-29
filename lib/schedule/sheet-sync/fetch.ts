import * as XLSX from 'xlsx';

// 구글 시트를 엑셀로 내려받아 탭별 문자열 표로 — 시트는 '링크가 있는 모든 사용자 · 뷰어'여야 한다(로그인 없이 읽는다).
// 엑셀로 받는 이유: 한 번에 모든 탭과 탭 이름이 온다(같은 파일에 달마다 탭이 늘어난다).

export interface SheetTab {
  name: string;
  rows: string[][];
}

export function tabsOfWorkbook(buf: ArrayBuffer | Buffer): SheetTab[] {
  const wb = XLSX.read(buf, { type: buf instanceof ArrayBuffer ? 'array' : 'buffer' });
  return wb.SheetNames.map((name) => ({
    name,
    rows: XLSX.utils.sheet_to_json<string[]>(wb.Sheets[name], { header: 1, raw: false, defval: '' }).map((r) => r.map((v) => String(v ?? ''))),
  }));
}

export async function fetchSheetTabs(spreadsheetId: string): Promise<SheetTab[]> {
  const res = await fetch(`https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=xlsx`, { cache: 'no-store', redirect: 'follow' });
  const type = res.headers.get('content-type') ?? '';
  if (res.status === 401 || res.status === 403 || type.includes('text/html')) {
    throw new Error("시트를 읽을 수 없습니다 — 공유 설정이 '링크가 있는 모든 사용자 · 뷰어'인지 확인하세요");
  }
  if (!res.ok) throw new Error(`시트 응답 ${res.status}`);
  return tabsOfWorkbook(await res.arrayBuffer());
}
