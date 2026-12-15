import type { ScanEntry } from './scan-match';

// 근무 스케줄 이미지(표 캡처·손글씨·카톡 사진) → Gemini 비전 판독 (2026-12-15).
// 원두봉투 판독(lib/garden-bean-scan.ts)과 같은 모델 폴백·JSON 강제 패턴. 저장은 하지 않는다 — 확인 화면에서 사람이 확정.

const MODELS = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash', 'gemini-2.0-flash-lite'];
const DOW = ['월', '화', '수', '목', '금', '토', '일'];

function promptOf(days: string[], presets: { label: string; start: string; end: string }[], names: string[]) {
  const dayList = days.map((d, i) => `${d}(${DOW[i]}, ${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))})`).join(', ');
  const presetList = presets.length ? presets.map((p) => `"${p.label}"=${p.start}~${p.end}`).join(', ') : '없음';
  return `이 이미지는 카페 근무 스케줄표야(표 캡처, 손글씨, 메신저 사진일 수 있어). 기울거나 일부만 보일 수 있어.
이번 주 날짜: ${dayList}
직원 명부(참고용, 이미지에 적힌 대로 옮겨): ${names.join(', ') || '없음'}
근무 파트 이름과 시간: ${presetList}

이미지에 보이는 근무를 사람 한 명·하루 한 구간씩 entries 로 나열해.
- name: 이미지에 적힌 이름 그대로(성을 붙이거나 고치지 마).
- date: 위 이번 주 날짜 중 하나를 YYYY-MM-DD 로. 요일만 적혀 있으면 요일로 맞춰. 이번 주 밖이면 실제 날짜를 그대로.
- start, end: 24시간제 HH:MM. "7-16"→07:00,16:00 / "10:30~19"→10:30,19:00 / 오후 표기는 24시간으로 바꿔. 파트 이름만 적혀 있으면 위 파트 시간으로.
- off: 휴무·OFF·휴·연차처럼 쉬는 날이면 true, start·end 는 null.
- raw: 그 칸에 적힌 원문 그대로(예: "7-16", "오픈", "OFF").
- 한 사람이 하루에 두 번 나눠 일하면 두 개로 나눠 적어.
- 빈 칸은 적지 마. 추측해서 만들지 마. 읽기 어려운 칸은 raw 에 보이는 대로 적고 start·end 는 null.
{"entries": [{"name": string, "date": string|null, "start": string|null, "end": string|null, "off": boolean, "raw": string}]}`;
}

export async function extractSchedule(
  imageBase64: string,
  mimeType: string,
  apiKey: string,
  ctx: { days: string[]; presets: { label: string; start: string; end: string }[]; names: string[] },
): Promise<ScanEntry[]> {
  const body = JSON.stringify({
    contents: [{ parts: [{ inline_data: { mime_type: mimeType, data: imageBase64 } }, { text: promptOf(ctx.days, ctx.presets, ctx.names) }] }],
    generationConfig: { response_mime_type: 'application/json', temperature: 0 },
  });

  let text: string | undefined;
  let lastError = '';
  for (const model of MODELS) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    if (res.status === 429 || res.status === 503) {
      lastError = `${model}: ${res.status}`;
      continue;
    }
    if (!res.ok) throw new Error(`Gemini 호출 실패(${res.status}): ${(await res.text()).slice(0, 200)}`);
    const j = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    text = j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('');
    if (text) break;
    lastError = `${model}: 빈 응답`;
  }
  if (!text) throw new Error(`AI 사용량 한도에 걸렸어요. 잠시 후 다시 시도해주세요. (${lastError})`);
  return parseEntries(JSON.parse(text));
}

/** 모델 응답 → ScanEntry[]. 배열로만 답하거나 필드가 빠져도 받아 준다. */
export function parseEntries(parsed: unknown): ScanEntry[] {
  const list = Array.isArray(parsed) ? parsed : ((parsed as { entries?: unknown })?.entries ?? []);
  if (!Array.isArray(list)) return [];
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
  return list
    .map((x) => (x ?? {}) as Record<string, unknown>)
    .map((x) => {
      const date = str(x.date);
      return {
        name: str(x.name) ?? '',
        date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null,
        start: str(x.start),
        end: str(x.end),
        off: x.off === true,
        raw: str(x.raw) ?? '',
      };
    })
    .filter((e) => e.name);
}
