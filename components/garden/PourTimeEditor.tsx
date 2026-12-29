'use client';

import { Stepper } from '@/components/garden/StepField';
import { POUR_TIME_STEP as STEP, defaultStarts, fmtTime, shiftStarts } from '@/lib/garden/pour-time';

// 푸어 시작 시각 설정 — 차수별 목록(2026-12-17 대표 결정 시안 A). 뜸 0:00 부터 추출 끝까지 한 줄씩 보이고, 1차부터 − / + 5초로 정한다.
// 앞 차수를 옮기면 뒤 차수도 같은 만큼 따라간다(shiftStarts). 태블릿 '레시피 조절' · 필터커피 설정 창 · 추출 화면의 창(PourTimeDialog)이 같이 쓴다.

const linkCls = 'text-body text-muted-foreground underline hover:text-foreground';
const linkStyle: React.CSSProperties = { background: 'none', border: 'none', padding: '10px 0', cursor: 'pointer', fontFamily: 'inherit', textUnderlineOffset: 4, whiteSpace: 'nowrap' };

export default function PourTimeEditor({
  starts,
  count,
  total,
  waters,
  bare = false,
  onChange,
}: {
  starts: number[] | null; // 1차부터의 시작 시각(초), null = 아직 정하지 않음
  count: number; // 푸어링 횟수(뜸 제외)
  total: number | null; // 추출 시간(초)
  waters: number[]; // 뜸부터의 붓는 양(g) — 이름 옆에 작게
  bare?: boolean; // 제목 줄 없이 목록만 — 창이 제목을 따로 그린다
  onChange: (starts: number[] | null) => void;
}) {
  const ready = !!starts && total != null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {!bare && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <span className="text-body">푸어 시작 시각</span>
          <button type="button" className={linkCls} style={linkStyle} disabled={!starts && total == null} onClick={() => onChange(starts ? null : defaultStarts(count, total))}>
            {starts ? '지우기' : total == null ? '추출 시간을 먼저 정해 주세요' : '정하기'}
          </button>
        </div>
      )}
      {ready && (
        <>
          <div className="border-b border-border">
            <Row name="뜸" water={waters[0]} fixed="0:00" />
            {starts.map((s, i) => (
              <Row key={i} name={`${i + 1}차`} water={waters[i + 1]}>
                <Stepper
                  label={`${i + 1}차 시작`}
                  text={fmtTime(s)}
                  minusOff={!shiftStarts(starts, i, -STEP, total)}
                  plusOff={!shiftStarts(starts, i, STEP, total)}
                  onStep={(dir) => onChange(shiftStarts(starts, i, dir * STEP, total) ?? starts)}
                />
              </Row>
            ))}
            <Row name="추출 끝" fixed={fmtTime(total)} />
          </div>
          {count > 1 && <span className="text-caption text-muted-foreground">앞 차수를 옮기면 뒤 차수도 같은 만큼 따라 옮겨져요</span>}
        </>
      )}
    </div>
  );
}

// 한 줄 — fixed 는 고칠 수 없는 시각(뜸 · 추출 끝). 스테퍼의 숫자 칸(폭 68, 오른쪽 버튼 40 + 간격 8)과 세로로 맞춘다
function Row({ name, water, fixed, children }: { name: string; water?: number; fixed?: string; children?: React.ReactNode }) {
  return (
    <div className={`border-t border-border ${fixed ? 'text-muted-foreground' : ''}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: fixed ? 48 : 60 }}>
      <span className="text-body" style={{ display: 'flex', alignItems: 'baseline', gap: 10, whiteSpace: 'nowrap' }}>
        {name}
        {water != null && <span className="tabular text-caption text-muted-foreground">+{water}g</span>}
      </span>
      {fixed ? (
        <span className="tabular text-title" style={{ width: 68, marginRight: 48, textAlign: 'center' }}>
          {fixed}
        </span>
      ) : (
        children
      )}
    </div>
  );
}
