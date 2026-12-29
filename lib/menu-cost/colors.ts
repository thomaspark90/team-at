// 메뉴 원가 — 재료 색. 원가 한 장의 막대에서 재료를 색으로도 알아보게 한다(2026-12-22 대표 지시).
//   · 색은 재료 이름에서 정한다(사과 = 빨강, 로즈마리 = 초록 …). 이름으로 못 정하면 재료 id 로 고정해 같은 재료는 늘 같은 색.
//   · 여덟 색은 밝은 화면 · 어두운 화면 각각 따로 고른 값이다. 포장 · 그 외는 재료가 아니라서 회색.
//   · 색만으로 구분하지 않는다 — 막대 아래와 표에 이름 · 금액을 늘 같이 적는다.

export interface Tone {
  light: string;
  dark: string;
}

const HUES = {
  blue: { light: '#257de0', dark: '#338ced' },
  orange: { light: '#f47230', dark: '#e76624' },
  aqua: { light: '#00b894', dark: '#00a888' },
  yellow: { light: '#f2a600', dark: '#d28e05' },
  magenta: { light: '#ee7fac', dark: '#e24d8b' },
  green: { light: '#008a17', dark: '#0aac23' },
  violet: { light: '#6a4ce2', dark: '#9887ef' },
  red: { light: '#ec4647', dark: '#eb6263' },
} satisfies Record<string, Tone>;

const ORDER: Tone[] = [HUES.blue, HUES.orange, HUES.aqua, HUES.yellow, HUES.magenta, HUES.green, HUES.violet, HUES.red];

/** 회색 — 포장 · 그 외처럼 재료가 아닌 조각. */
export const NEUTRAL: Tone = { light: '#b5b5b5', dark: '#5a5a5a' };

// 앞에서부터 찾는다 — 「사과 시나몬 청」은 사과(빨강)가 먼저 걸린다.
const BY_NAME: [RegExp, Tone][] = [
  [/사과|딸기|토마토|체리|석류|라즈베리|히비스커스/, HUES.red],
  [/로즈마리|민트|바질|허브|말차|녹차|라임|타임|애플민트|키위/, HUES.green],
  [/레몬|유자|바나나|꿀|파인애플|생강|망고|원당|설탕|시럽/, HUES.yellow],
  [/시나몬|계피|오렌지|자몽|당근|귤|카라멜|캐러멜|호박|감/, HUES.orange],
  [/블루베리|포도|라벤더|자색|가지|카시스/, HUES.violet],
  [/복숭아|자두|장미|로즈|벚꽃|베리/, HUES.magenta],
  [/물|얼음|소금|탄산|토닉/, HUES.blue],
  [/우유|크림|요거트|코코넛|두유|오트/, HUES.aqua],
];

export function ingredientTone(name: string, id: number): Tone {
  for (const [re, tone] of BY_NAME) if (re.test(name)) return tone;
  return ORDER[Math.abs(id) % ORDER.length];
}
