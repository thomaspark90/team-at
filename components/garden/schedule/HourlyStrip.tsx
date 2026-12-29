'use client';

import { useEffect, useState } from 'react';
import { fmtMd } from '@/lib/teaching/kst';
import { hourRange, hourlyStaff, laneOrder, roleCountsOf } from '@/lib/schedule/time';
import type { Shift, Staff, TagDef } from '@/lib/schedule/types';
import type { StoreId } from '@/lib/types';
import { crewDefsFor, crewsOfDay, extraSegments, type Seg } from '@/lib/schedule/crews';
import CrewBars from './CrewBars';
import RoleEditor from './RoleEditor';

// 시간대별 인원 — 기본은 사람별 시간 막대(CrewBars, 2026-12-29): 오픈 · 미들 · 마감을 색으로 나눠 보여 준다.
// 아래 표는 「담당 역할 보이기」를 켰을 때만 쓴다(ROLE_TOGGLE 이 꺼져 있는 동안은 나오지 않는다): 날짜마다 시간 칸에(7시부터 마지막 퇴근까지, 더 이른 출근이 있으면 6시부터) 인원수 · 역할별 요약(색 점+수) · 이름(옆에 역할 색 점).
// 이름은 사람마다 한 줄만 쓰고(두 역할이어도 중복 없음), 출근 시각 순으로 줄을 고정한다 —
// 먼저 퇴근한 사람 자리는 비워 두어 다른 이름이 위로 밀려 올라가지 않는다(2026-11-06 대표 지시).
// 역할 표시는 우측 상단 버튼으로 숨길 수 있다(브라우저에 기억). 범례도 같은 자리. 운영진은 '역할 편집'으로 그 자리에서 역할을 고친다.
const EARLIEST = 6;
const OPEN = 7; // 근무가 7시부터 있어 7시는 늘 보인다(2026-12-16 대표 지시)
const CLOSE = 22;
const DATE_W = 56; // 날짜 칸 — '12/14(월)'에 딱 맞춘 폭
const NONE_COLOR = 'transparent';
// 범례 — 같은 색(제빵·제과)은 한 항목으로
const legendOf = (roles: TagDef[]) =>
  roles.reduce<{ color: string; label: string }[]>((acc, r) => {
    const color = r.color ?? NONE_COLOR;
    const hit = acc.find((x) => x.color === color);
    if (hit) hit.label += `·${r.label}`;
    else acc.push({ color, label: r.label });
    return acc;
  }, []);
const STORAGE_KEY = 'garden-schedule-show-roles';
// 「담당 역할 보이기」 버튼(2026-12-16 대표 지시로 뺌). true 로 바꾸면 버튼과 역할 표시가 돌아온다. 꺼 둔 동안은 예전에 보이기를 눌러 둔 기기에서도 역할이 보이지 않는다.
const ROLE_TOGGLE: boolean = false;

function Dot({ color, label }: { color: string; label: string }) {
  return (
    <span
      aria-label={label}
      title={label}
      className="inline-block h-[9px] w-[9px] shrink-0 rounded-full border border-foreground/30 align-middle"
      style={{ background: color }}
    />
  );
}

export default function HourlyStrip({
  days,
  shifts,
  staff,
  roles,
  store,
  onStaffChanged,
  leadWarn,
  planShifts,
}: {
  days: string[];
  shifts: Shift[];
  staff: Staff[];
  roles: TagDef[];
  store: StoreId;
  onStaffChanged?: () => Promise<void> | void; // 있으면 운영진 — 역할 편집 버튼을 보여준다
  leadWarn?: boolean; // 책임 태그 가진 사람이 없는 시간대를 노랗게(운영진 계획 보기)
  planShifts?: Shift[]; // 있으면 실제 보기 — 계획보다 더 근무한 구간을 빨강으로 잇는다
}) {
  const [showRoles, setShowRoles] = useState(false); // 기본은 숨김 — '보이기'를 누른 기기만 기억해서 보여 준다
  const [editingRoles, setEditingRoles] = useState(false);
  useEffect(() => {
    setShowRoles(ROLE_TOGGLE && localStorage.getItem(STORAGE_KEY) === '1');
  }, []);
  const toggleRoles = () => {
    setShowRoles((v) => {
      localStorage.setItem(STORAGE_KEY, v ? '0' : '1');
      return !v;
    });
  };

  const nameOf = new Map(staff.map((s) => [s.id, s.name]));
  const rolesOf = new Map(staff.map((s) => [s.id, s.roles]));
  const COLOR = new Map(roles.map((r) => [r.key, r.color ?? NONE_COLOR]));
  const LABEL = new Map(roles.map((r) => [r.key, r.label]));
  const LEGEND = legendOf(roles);
  const roleKeys = roles.map((r) => r.key);
  const hasLead = new Set(staff.filter((s) => s.dutyTag).map((s) => s.id));
  const [FROM, TO] = hourRange(shifts, EARLIEST, OPEN, CLOSE);
  const HOURS = Array.from({ length: TO - FROM }, (_, i) => FROM + i);
  let noLeadCells = 0;
  const rows = days.map((d) => {
    const dayShifts = shifts.filter((s) => s.date === d);
    const hours = hourlyStaff(dayShifts, FROM, TO);
    // 계획보다 더 근무한 구간 — 사람별로 그날의 실제 근무에서 계획을 뺀 나머지
    const segs = (list: Shift[]) => {
      const m = new Map<number, Seg[]>();
      for (const s of list) if (!s.isOff && s.start != null && s.end != null) m.set(s.staffId, [...(m.get(s.staffId) ?? []), { start: s.start, end: s.end }]);
      return m;
    };
    const planOf = planShifts && segs(planShifts.filter((s) => s.date === d));
    const extra = planOf && new Map(Array.from(segs(dayShifts.filter((s) => s.kind === 'actual'))).map(([id, a]) => [id, extraSegments(a, planOf.get(id) ?? [])] as const).filter(([, x]) => x.length > 0));
    const lanes = laneOrder(dayShifts, (id) => nameOf.get(id) ?? '');
    return {
      d,
      crews: crewsOfDay(dayShifts, (id) => nameOf.get(id) ?? '', planShifts?.filter((s) => s.date === d), crewDefsFor(store, d)),
      extra,
      cells: hours.map((ids) => {
        const byRole = roleCountsOf(ids, rolesOf, roleKeys);
        const noLead = !!leadWarn && ids.length > 0 && !ids.some((id) => hasLead.has(id));
        if (noLead) noLeadCells++;
        return {
          ids,
          noLead,
          // 역할별 인원 — 두 역할인 사람은 두 역할에 다 센다(맡을 수 있는 사람 수). 역할 없는 사람은 빈 점.
          summary: [
            ...roles.filter((r) => byRole[r.key].length > 0).map((r) => ({ color: r.color ?? NONE_COLOR, label: r.label, n: byRole[r.key].length })),
            ...(byRole.none.length ? [{ color: NONE_COLOR, label: '역할 미지정', n: byRole.none.length }] : []),
          ],
          lane: lanes.map((id) => (ids.includes(id) ? id : null)),
        };
      }),
    };
  });

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="m-0 text-title">
          시간대별 인원
          {leadWarn && noLeadCells > 0 && <span className="ml-3 text-caption font-normal ta-tone-warn" title="책임 태그(매니저 등)를 가진 사람이 아무도 없는 시간대">책임자 없는 시간대 {noLeadCells}</span>}
        </h2>
        <div className="flex flex-wrap items-center gap-4">
          {showRoles && (
            <ul className="m-0 flex list-none items-center gap-3 p-0 text-caption text-muted-foreground" aria-label="역할 범례">
              {LEGEND.map((l) => (
                <li key={l.color} className="flex items-center gap-1"><Dot color={l.color} label={l.label} />{l.label}</li>
              ))}
              <li className="flex items-center gap-1"><Dot color={NONE_COLOR} label="역할 미지정" />미지정</li>
            </ul>
          )}
          <div className="flex flex-col items-end gap-1">
            {ROLE_TOGGLE && <button type="button" className="ta-btn" onClick={toggleRoles}>{showRoles ? '담당 역할 숨기기' : '담당 역할 보이기'}</button>}
            {onStaffChanged && (
              <button type="button" className="text-caption text-muted-foreground underline underline-offset-2 hover:text-foreground" onClick={() => setEditingRoles(true)}>
                역할 편집하기
              </button>
            )}
          </div>
        </div>
      </div>
      {editingRoles && onStaffChanged && <RoleEditor staff={staff} roles={roles} store={store} onChanged={onStaffChanged} onClose={() => setEditingRoles(false)} />}
      {!showRoles && <CrewBars store={store} showExtra={!!planShifts} days={rows.map((r) => ({ d: r.d, crews: r.crews, extra: r.extra, counts: r.cells.map((c) => c.ids.length), noLead: r.cells.map((c) => c.noLead) }))} hours={HOURS} nameOf={(id) => nameOf.get(id) ?? ''} />}
      <div className={showRoles ? 'overflow-x-auto' : 'hidden'}>
        <table className="w-full table-fixed border-collapse" style={{ minWidth: DATE_W + HOURS.length * 65 }}>
          <thead>
            <tr className="border-b border-foreground">
              <th style={{ width: DATE_W }} />
              {HOURS.map((h) => (
                <th key={h} className="px-1 pb-1 text-left text-caption font-normal tabular text-muted-foreground">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {showRoles && rows.map(({ d, cells }) => (
              <tr key={d} className="border-t border-border">
                <td className="whitespace-nowrap py-2 align-top text-caption tabular text-foreground">{fmtMd(d)}</td>
                {cells.map((c, i) => (
                  <td key={i} className={`px-1 py-2 align-top whitespace-nowrap ${c.noLead ? 'bg-tone-warn/45' : ''}`} title={c.ids.length ? `${HOURS[i]}시 ${c.ids.length}명${c.noLead ? ' · 책임자 없음' : ''}` : undefined}>
                    {c.ids.length > 0 && (
                      <>
                        <div className="text-caption font-medium tabular">{c.ids.length}명</div>
                        {showRoles && (
                          // 칸 폭보다 길 수 있어 줄바꿈 — 높이를 2줄로 고정해야 아래 이름 줄이 칸마다 같은 높이에서 시작한다
                          <div className="flex h-[28px] flex-wrap content-start gap-x-2 overflow-hidden text-caption tabular leading-[14px] text-muted-foreground">
                            {c.summary.map((s) => (
                              <span key={s.label} className="flex items-center gap-[3px]" title={`${s.label} ${s.n}명`}>
                                <Dot color={s.color} label={s.label} />{s.n}
                              </span>
                            ))}
                          </div>
                        )}
                        <div className="mt-1">
                          {c.lane.map((id, k) => (
                            <div key={k} className="flex h-[14px] items-center gap-1 text-caption leading-[14px]">
                              {id != null && (
                                <>
                                  <span className="text-foreground">{nameOf.get(id)}</span>
                                  {showRoles &&
                                    (rolesOf.get(id) ?? []).filter((r) => COLOR.has(r)).map((r) => <Dot key={r} color={COLOR.get(r)!} label={LABEL.get(r) ?? r} />)}
                                </>
                              )}
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
