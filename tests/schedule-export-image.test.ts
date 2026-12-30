import { describe, expect, it } from 'vitest';
import { IMAGE_WIDTH, monthImage, monthImages, weekImage, type ImageOp } from '@/lib/schedule/export-image';
import { monthWeeks } from '@/lib/schedule/month';
import { weekDays } from '@/lib/schedule/time';
import type { Shift, WeekData } from '@/lib/schedule/types';

let id = 0;
const shift = (p: Partial<Shift>): Shift => ({ id: ++id, date: '2027-01-04', store: 'pangyo', staffId: 1, kind: 'plan', isOff: false, source: 'app', uncertain: false, start: 420, end: 960, ...p });
const week = (weekStart: string, shifts: Shift[], o: Partial<WeekData> = {}) =>
  ({ weekStart, days: weekDays(weekStart), published: true, staff: [{ id: 1, name: '가나다' }, { id: 2, name: '라마바' }, { id: 3, name: '사아자' }], shifts, leaves: [], ...o }) as unknown as WeekData;
const texts = (ops: ImageOp[]) => ops.flatMap((o) => (o.t === 'text' ? [o.text] : []));
const rects = (ops: ImageOp[]) => ops.flatMap((o) => (o.t === 'rect' ? [o.fill] : []));

describe('근무표 이미지', () => {
  it('주 — 요일별 명단. 조 머리줄 아래 그날 그 조의 이름, 인원수 · 만든 시각이 들어간다', () => {
    const img = weekImage(week('2027-01-04', [shift({}), shift({ staffId: 2, start: 600, end: 1140 }), shift({ staffId: 2, date: '2027-01-05', start: 600, end: 1140 })]), 'pangyo', '12/29 16:40 기준');
    const t = texts(img.ops);
    expect(img.width).toBe(IMAGE_WIDTH);
    expect(img.title).toBe('판교 근무표 · 1/4(월)–1/10(일)');
    expect(t).toEqual(expect.arrayContaining(['가나다', '라마바', 'O', '오픈 7–16', 'M', '미들 10–19', '2명', '1명', '12/29 16:40 기준']));
    expect(t.filter((x) => x === '라마바')).toHaveLength(2); // 일한 날마다 한 번
    expect(t).not.toContain('사아자');
    expect(t).not.toContain('마감 13–22'); // 아무도 없는 묶음은 머리줄도 없다
    expect(t).not.toContain('7–16'); // 묶음의 시각과 같으면 이름만
    expect(rects(img.ops)).toEqual(['open', 'middle']); // 색은 머리줄의 점뿐
    expect(img.draft).toBe(false);
    expect(img.empty).toBe(false);
    expect(img.fileName).toBe('가든서비스_판교_근무표_2027-01-04.png');
  });
  it('묶음은 시각으로 — 7–16 = O · 10–19 = M · 13–22 = C. 평일 10–19(그날의 조는 마감)도 미들 묶음', () => {
    const w = week('2027-01-04', [shift({}), shift({ staffId: 2, start: 600, end: 1140 }), shift({ staffId: 3, start: 780, end: 1320 })]);
    const t = texts(weekImage(w, 'pangyo', '').ops);
    expect(t.filter((x) => ['오픈 7–16', '가나다', '미들 10–19', '라마바', '마감 13–22', '사아자'].includes(x))).toEqual(['오픈 7–16', '가나다', '미들 10–19', '라마바', '마감 13–22', '사아자']);
  });
  it('묶음의 시각과 다르면 그날의 조 묶음에 넣고 이름 아래에 시각 — 줄 높이는 그대로', () => {
    const t = texts(weekImage(week('2027-01-04', [shift({ start: 450, end: 870 }), shift({ staffId: 2, start: 480, end: 720 }), shift({ staffId: 2, start: 1020, end: 1260 })]), 'pangyo', '').ops);
    expect(t).toEqual(expect.arrayContaining(['오픈 7–16', '가나다', '7:30–14:30', '라마바', '8–12 · 17–21']));
    expect(weekImage(week('2027-01-04', [shift({ start: 450, end: 870 })]), 'pangyo', '').height).toBe(weekImage(week('2027-01-04', [shift({})]), 'pangyo', '').height);
  });
  it('다른 지점 근무 · 실제 기록 · 쉼은 그리지 않는다', () => {
    const img = weekImage(week('2027-01-04', [shift({}), shift({ staffId: 2, store: 'yangjae' }), shift({ staffId: 3, kind: 'actual' }), shift({ staffId: 3, date: '2027-01-05', isOff: true, start: undefined, end: undefined })]), 'pangyo', '');
    expect(texts(img.ops)).toContain('가나다');
    expect(texts(img.ops)).not.toContain('라마바');
    expect(texts(img.ops)).not.toContain('사아자');
  });
  it('배포하지 않은 주도 그리고 「배포 전 초안」을 찍는다 — 초안도 강조도 없으면 그 줄만큼 짧다', () => {
    const img = weekImage(week('2027-01-04', [shift({})], { published: false }), 'pangyo', '');
    expect(img.draft).toBe(true);
    expect(texts(img.ops)).toContain('배포 전 초안');
    expect(img.ops.some((o) => o.t === 'text' && o.text === '배포 전 초안' && o.color === 'warn')).toBe(true);
    expect(img.height - weekImage(week('2027-01-04', [shift({})]), 'pangyo', '').height).toBe(52);
  });
  it('파트타임은 따로 묶지 않고 이름 옆 「PT」', () => {
    const staff = [{ id: 1, name: '가나다' }, { id: 2, name: '라마바', employment: 'part_time' }];
    const img = weekImage(week('2027-01-04', [shift({}), shift({ staffId: 2 })], { staff } as unknown as Partial<WeekData>), 'pangyo', '');
    const t = texts(img.ops);
    expect(t.filter((x) => ['가나다', '라마바', 'PT'].includes(x))).toEqual(['가나다', '라마바', 'PT']);
    expect(t).not.toContain('파트타임');
    const of = (text: string) => img.ops.find((o) => o.t === 'text' && o.text === text) as Extract<ImageOp, { t: 'text' }>;
    expect(of('PT').x).toBeGreaterThan(of('라마바').x); // 이름 바로 오른쪽
    expect(of('PT').color).toBe('dim'); // 이름보다 옅게
  });
  it('휴가인 사람은 맨 아래 「휴가」 묶음에 종류 없이 — 그날 근무하는 사람은 빼고, 인원수에 세지 않는다', () => {
    const away = [
      { staffId: 2, date: '2027-01-04' },
      { staffId: 1, date: '2027-01-04' }, // 그날 근무 — 휴가 묶음에 안 나온다
      { staffId: 3, date: '2027-01-12' }, // 다른 주
    ];
    const img = weekImage(week('2027-01-04', [shift({})], { away } as unknown as Partial<WeekData>), 'pangyo', '');
    const t = texts(img.ops);
    expect(t.slice(t.indexOf('휴가'))).toEqual(expect.arrayContaining(['휴가', '라마바', '1명']));
    expect(t.filter((x) => x === '가나다')).toHaveLength(1);
    expect(t).not.toContain('사아자');
    expect(t).not.toContain('연차');
    const of = (text: string) => img.ops.find((o) => o.t === 'text' && o.text === text) as Extract<ImageOp, { t: 'text' }>;
    expect(of('라마바').color).toBe('muted');
  });
  it('근무가 없으면 빈 그림으로 알린다 — 휴가자만 있는 주도', () => {
    expect(weekImage(week('2027-01-04', []), 'pangyo', '').empty).toBe(true);
    expect(weekImage(week('2027-01-04', [], { away: [{ staffId: 1, date: '2027-01-04' }] } as unknown as Partial<WeekData>), 'pangyo', '').empty).toBe(true);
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
    expect(t.slice(t.indexOf('1/1(금)–1/3(일)') + 1, t.indexOf('O'))).toEqual(['금', '1', '토', '2', '일', '3']); // 12/28~31 머리 없음
    expect(t).not.toContain('1/11(월)–1/17(일)');
    expect(img.draft).toBe(true); // 넷째 · 다섯째 주가 배포 전
    expect(img.height).toBeGreaterThan(weekImage(weeks[1], 'pangyo', '').height * 2.5); // 네 주를 이은 한 장(머리는 한 번)
    // 주마다 한 장 — 카카오톡이 긴 변 기준으로 줄여도 글자가 남게, 한 장이 가로의 3배보다 길지 않다
    const each = monthImages(weeks, 'pangyo', '2027-01', '');
    expect(each.length).toBeGreaterThan(3);
    for (const one of each) expect(one.height).toBeLessThan(IMAGE_WIDTH * 3);
    expect(new Set(each.map((e) => e.fileName)).size).toBe(each.length);
  });
  it('내 스케줄 — 내 이름만 진하고 나머지 이름은 글자 50%', () => {
    const w = week('2027-01-04', [shift({ start: 420, end: 840 }), shift({ staffId: 2, start: 600, end: 1140 })]);
    const img = weekImage(w, 'pangyo', '', 2);
    const of = (text: string) => img.ops.find((o) => o.t === 'text' && o.text === text) as Extract<ImageOp, { t: 'text' }>;
    expect(img.focused).toBe(true);
    expect([of('라마바').color, of('라마바').bold]).toEqual(['fg', true]);
    expect([of('가나다').color, of('7–14').color]).toEqual(['dim', 'dim']);
    expect(texts(img.ops)).toContain('라마바 님 근무');
    expect(img.fileName).toBe('가든서비스_판교_근무표_2027-01-04_라마바.png');
  });
  it('내 스케줄 — 내가 없는 그림은 흐리지 않는다', () => {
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
  it("이름별 표(layout 'grid') — 사람마다 한 줄, 칸에 조 글자. 시각이 다른 날은 시각, 휴가인 날은 「휴가」, 파트타임은 PT", () => {
    const w = week(
      '2027-01-04',
      [shift({}), shift({ date: '2027-01-05' }), shift({ staffId: 2, start: 780, end: 1320 }), shift({ staffId: 2, date: '2027-01-05', start: 450, end: 870 })],
      { staff: [{ id: 1, name: '가나다' }, { id: 2, name: '라마바', employment: 'part_time' }, { id: 3, name: '사아자' }], away: [{ staffId: 3, date: '2027-01-04' }, { staffId: 1, date: '2027-01-06' }] } as unknown as Partial<WeekData>,
    );
    const img = weekImage(w, 'pangyo', '', null, 'grid');
    const t = texts(img.ops);
    expect(t.filter((x) => ['가나다', '라마바', '사아자'].includes(x))).toEqual(['가나다', '라마바', '사아자']); // 이름은 한 번씩 — 오픈 → 마감 → 휴가만 있는 사람
    expect(t.filter((x) => x === 'O')).toHaveLength(3); // 범례 1 + 칸 2
    expect(t.filter((x) => x === 'C')).toHaveLength(2); // 범례 1 + 칸 1
    expect(t).toEqual(expect.arrayContaining(['7:30–14:30', 'PT', '7–16', '10–19', '13–22', '2명']));
    expect(t.filter((x) => x === '휴가')).toHaveLength(2);
    expect(t).not.toContain('오픈 7–16'); // 조 머리줄은 명단 모양에만
    expect(img.empty).toBe(false);
    const mine = weekImage(w, 'pangyo', '', 2, 'grid');
    expect(mine.focused).toBe(true);
    expect(mine.ops.some((o) => o.t === 'text' && o.text === '가나다' && o.color === 'dim')).toBe(true);
    expect(mine.ops.some((o) => o.t === 'text' && o.text === '라마바' && o.bold)).toBe(true);
  });
});
