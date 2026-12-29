import { describe, expect, it } from 'vitest';
import { IMAGE_WIDTH, monthImage, monthImages, weekImage, type ImageOp } from '@/lib/schedule/export-image';
import { monthWeeks } from '@/lib/schedule/month';
import { weekDays } from '@/lib/schedule/time';
import type { LeaveMark, Shift, WeekData } from '@/lib/schedule/types';

let id = 0;
const shift = (p: Partial<Shift>): Shift => ({ id: ++id, date: '2027-01-04', store: 'pangyo', staffId: 1, kind: 'plan', isOff: false, source: 'app', uncertain: false, start: 420, end: 960, ...p });
const week = (weekStart: string, shifts: Shift[], o: Partial<WeekData> = {}) =>
  ({ weekStart, days: weekDays(weekStart), published: true, staff: [{ id: 1, name: '가나다' }, { id: 2, name: '라마바' }, { id: 3, name: '사아자' }], shifts, leaves: [], ...o }) as unknown as WeekData;
const texts = (ops: ImageOp[]) => ops.flatMap((o) => (o.t === 'text' ? [o.text] : []));
const rects = (ops: ImageOp[]) => ops.flatMap((o) => (o.t === 'rect' ? [o.fill] : []));

describe('근무표 이미지', () => {
  it('주 — 이름 × 요일 표. 근무한 사람만 줄로, 조 색 · 인원수 · 만든 시각이 들어간다', () => {
    const img = weekImage(week('2027-01-04', [shift({}), shift({ staffId: 2, start: 600, end: 1140 }), shift({ staffId: 2, date: '2027-01-05', start: 600, end: 1140 })]), 'pangyo', '12/29 16:40 기준');
    const t = texts(img.ops);
    expect(img.width).toBe(IMAGE_WIDTH);
    expect(img.title).toBe('판교 근무표 · 1/4(월)–1/10(일)');
    expect(t).toEqual(expect.arrayContaining(['가나다', '라마바', '7–16', '10–19', '2명', '1명', '오픈', '마감', '12/29 16:40 기준']));
    expect(t).not.toContain('사아자');
    expect(rects(img.ops)).toEqual(expect.arrayContaining(['open', 'close']));
    expect(img.draft).toBe(false);
    expect(img.empty).toBe(false);
    expect(img.fileName).toBe('가든서비스_판교_근무표_2027-01-04.png');
  });
  it('다른 지점 근무 · 실제 기록 · 쉼은 그리지 않는다', () => {
    const img = weekImage(week('2027-01-04', [shift({}), shift({ staffId: 2, store: 'yangjae' }), shift({ staffId: 3, kind: 'actual' }), shift({ staffId: 3, date: '2027-01-05', isOff: true, start: undefined, end: undefined })]), 'pangyo', '');
    expect(texts(img.ops)).toContain('가나다');
    expect(texts(img.ops)).not.toContain('라마바');
    expect(texts(img.ops)).not.toContain('사아자');
  });
  it('배포하지 않은 주도 그리고 「배포 전 초안」을 찍는다', () => {
    const img = weekImage(week('2027-01-04', [shift({})], { published: false }), 'pangyo', '');
    expect(img.draft).toBe(true);
    expect(texts(img.ops)).toContain('배포 전 초안');
    expect(rects(img.ops)).toContain('warn');
  });
  it('승인된 연차만 「연차」, 병가 · 오프는 사유 없이 「휴무」, 신청 중 · 근무 불가는 그리지 않는다', () => {
    const leaves: LeaveMark[] = [
      { staffId: 1, date: '2027-01-05', type: 'annual' },
      { staffId: 1, date: '2027-01-06', type: 'sick' },
      { staffId: 1, date: '2027-01-07', type: 'annual', pending: true },
      { staffId: 1, date: '2027-01-08', type: 'unavailable' },
    ];
    const t = texts(weekImage(week('2027-01-04', [shift({})], { leaves }), 'pangyo', '').ops);
    expect(t.filter((x) => x === '연차')).toHaveLength(1);
    expect(t.filter((x) => x === '휴무')).toHaveLength(1);
    expect(t).not.toContain('병가');
  });
  it('나눠 일하면 두 줄로 적는다', () => {
    const t = texts(weekImage(week('2027-01-04', [shift({ start: 480, end: 720 }), shift({ start: 1020, end: 1260 })]), 'pangyo', '').ops);
    expect(t).toEqual(expect.arrayContaining(['8–12', '17–21']));
  });
  it('30분 단위 시각은 출근 · 퇴근 두 줄로 나눈다', () => {
    const t = texts(weekImage(week('2027-01-04', [shift({ start: 450, end: 870 })]), 'pangyo', '').ops);
    expect(t).toEqual(expect.arrayContaining(['7:30–', '14:30']));
  });
  it('근무가 없으면 빈 그림으로 알린다', () => {
    expect(weekImage(week('2027-01-04', []), 'pangyo', '').empty).toBe(true);
    expect(monthImage([week('2027-01-04', [])], 'pangyo', '2027-01', '').empty).toBe(true);
  });
  it('월 — 1일~말일만. 걸친 주의 다른 달 날짜와 그날만 일한 사람은 빠지고, 근무 없는 주는 건너뛴다', () => {
    const starts = monthWeeks('2027-01'); // 12/28 · 1/4 · 1/11 · 1/18 · 1/25
    const weeks = starts.map((w, i) =>
      week(
        w,
        i === 0
          ? [shift({ date: '2026-12-30', staffId: 2 }), shift({ date: '2027-01-02', start: 540, end: 1080 })] // 12/30 은 12월
          : i === 2
            ? [] // 근무 없는 주
            : [shift({ date: w })],
        { published: i < 3 },
      ),
    );
    const img = monthImage(weeks, 'pangyo', '2027-01', '');
    const t = texts(img.ops);
    expect(img.title).toBe('판교 근무표 · 2027년 1월');
    expect(img.fileName).toBe('가든서비스_판교_근무표_2027-01.png');
    expect(t).toEqual(expect.arrayContaining(['1/1(금)–1/3(일)', '1/4(월)–1/10(일)', '1/25(월)–1/31(일)', '9–18']));
    expect(t).not.toContain('라마바'); // 12월 날짜에만 일함
    expect(t.slice(t.indexOf('1/1(금)–1/3(일)') + 1, t.indexOf('가나다'))).toEqual(['금', '1', '토', '2', '일', '3']); // 12/28~31 머리 없음
    expect(t).not.toContain('1/11(월)–1/17(일)');
    expect(img.draft).toBe(true); // 넷째 · 다섯째 주가 배포 전
    expect(img.height).toBeGreaterThan(weekImage(weeks[1], 'pangyo', '').height * 3);
    // 주마다 한 장 — 카카오톡이 긴 변 기준으로 줄여도 글자가 남게, 한 장이 가로의 3배보다 길지 않다
    const each = monthImages(weeks, 'pangyo', '2027-01', '');
    expect(each.length).toBeGreaterThan(3);
    for (const one of each) expect(one.height).toBeLessThan(IMAGE_WIDTH * 3);
    expect(new Set(each.map((e) => e.fileName)).size).toBe(each.length);
  });
  it('내 스케줄 — 내 줄만 색이 남고 나머지 줄은 배경색 없이 글자 50%', () => {
    const w = week('2027-01-04', [shift({}), shift({ staffId: 2, start: 600, end: 1140 })]);
    const img = weekImage(w, 'pangyo', '', 2);
    const of = (text: string) => img.ops.find((o) => o.t === 'text' && o.text === text) as Extract<ImageOp, { t: 'text' }>;
    expect(img.focused).toBe(true);
    expect([of('라마바').color, of('라마바').bold]).toEqual(['fg', true]);
    expect([of('가나다').color, of('7–16').color, of('10–19').color]).toEqual(['dim', 'dim', 'fg']);
    expect(img.ops.flatMap((o) => (o.t === 'rect' && o.r === 12 ? [o.fill] : []))).toEqual(['close']); // 칸 색은 내 칸 하나뿐(범례는 그대로 둔다)
    expect(texts(img.ops)).toContain('라마바 님 근무');
    expect(img.fileName).toBe('가든서비스_판교_근무표_2027-01-04_라마바.png');
  });
  it('내 스케줄 — 내 줄이 없는 그림은 흐리지 않는다', () => {
    const img = weekImage(week('2027-01-04', [shift({})]), 'pangyo', '', 3);
    expect(img.focused).toBe(false);
    expect(img.ops.some((o) => o.t === 'text' && o.color === 'dim')).toBe(false);
    expect(img.fileName).toBe('가든서비스_판교_근무표_2027-01-04.png');
  });
  it('주말 · 공휴일은 요일을 붉게', () => {
    const img = weekImage(week('2026-12-28', [shift({ date: '2026-12-28' })]), 'pangyo', '');
    const red = img.ops.flatMap((o) => (o.t === 'text' && o.color === 'red' ? [o.text] : []));
    expect(red).toEqual(['금', '1', '토', '2', '일', '3']); // 1/1 신정
  });
});
