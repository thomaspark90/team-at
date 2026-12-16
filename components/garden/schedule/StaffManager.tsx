'use client';

import { useCallback, useEffect, useState } from 'react';
import SegmentControl from '@/components/nav/SegmentControl';
import SignupRequests from './SignupRequests';
import StoreToggles from './StoreToggles';
import { leaveRemaining, needsActiveCheck } from '@/lib/schedule/time';
import { leaveExpiry, statutoryLeave } from '@/lib/schedule/leave';
import { STORES, type StoreId } from '@/lib/types';
import { EMPLOYMENT_LABEL, type Employment, type Staff, type StaffRole, type TagDef } from '@/lib/schedule/types';
import TagListEditor from './TagListEditor';
import StaffAccessMatrix from './StaffAccessMatrix';
import BrewerSettings from '@/components/garden/BrewerSettings';
import { useBrewerRoster } from '@/components/garden/useBrewerRoster';
import { AccountsView } from '@/components/settings/accounts/Accounts';
import { useAccountsAdmin } from '@/components/settings/accounts/useAccountsAdmin';

// 직원 명부 화면 — 추가·이름·기본 지점·근무 지점·입사일·재직. 삭제는 없다(지난 기록을 지키기 위해 재직만 끈다).
// 2026-11-26 직원 명부 통합(대표 결정): 사람에 관한 설정을 이 화면의 「묶음」으로 모은다.
//   기본 · 근로      = 예전 명부의 열을 둘로 나눈 것(운영진)
//   업무 지정        = 필터커피 내리는 사람 · 원두 수령 담당 · 알림 담당
//   권한(관리자만)   = 섹션 · 화면 출입 · 운영진 · 교육 코멘트 열람 — 설정 › 계정의 권한 표와 같은 칸, 같은 저장
// 권한 · 알림은 로그인 계정에 붙는 값이라 계정이 연결된 사람만 켤 수 있다. 명부에 없는 계정(대표 · 외부 담당자)과 계정 도구는 화면 아래에 따로 둔다.
type Group = 'basic' | 'work' | 'duty' | 'perm';
type Row = Staff & { userId: string | null; lastWorked: string | null; account: 'login' | 'roster' | null; suggestedWeeklyHours: number | null };
type Account = { userId: string; name: string | null; label: string; linkedStaffId: number | null };

type StatusFilter = 'active' | 'left' | 'all';
type Balance = { staffId: number; total: number; asOf: string };
type LeaveRec = { staffId: number; type: string; date: string };

const api = '/api/garden-schedule/staff';

export default function StaffManager() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [today, setToday] = useState('');
  const [status, setStatus] = useState<StatusFilter>('active');
  const [store, setStore] = useState<'all' | StoreId>('all');
  const [name, setName] = useState('');
  const [homeStore, setHomeStore] = useState<StoreId>('yangjae');
  const [error, setError] = useState<string | null>(null);
  const [balances, setBalances] = useState<Balance[]>([]);
  const [roleDefs, setRoleDefs] = useState<TagDef[]>([]);
  const [dutyDefs, setDutyDefs] = useState<TagDef[]>([]);
  const [editingTags, setEditingTags] = useState<'role' | 'duty' | null>(null);
  const [leaveRecs, setLeaveRecs] = useState<LeaveRec[]>([]);
  const [group, setGroup] = useState<Group>('basic');
  const ctl = useAccountsAdmin();
  const brew = useBrewerRoster();
  const admin = ctl.isAdmin === true;

  // 설정에서 넘어올 때 ?g=perm 처럼 묶음을 지정할 수 있다(권한이 없으면 아래에서 기본으로 되돌린다)
  useEffect(() => {
    const g = new URLSearchParams(window.location.search).get('g');
    if (g === 'work' || g === 'duty' || g === 'perm') setGroup(g);
  }, []);

  // 연차는 연차·휴무 패널과 같은 API — 여기서는 총개수 입력과 잔여만 보여 준다
  const loadLeave = useCallback(async () => {
    const r = await fetch('/api/garden-schedule/leave', { cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (r.ok && !j.error) {
      setBalances(j.balances);
      setLeaveRecs(j.records);
    }
  }, []);

  const load = useCallback(async () => {
    const r = await fetch(api, { cache: 'no-store' });
    const j = await r.json().catch(() => ({ error: '불러오지 못했습니다.' }));
    if (!r.ok || j.error) return setError(j.error ?? '불러오지 못했습니다.');
    setRows(j.staff);
    setRoleDefs(j.roles ?? []);
    setDutyDefs(j.dutyTags ?? []);
    setAccounts(j.accounts ?? []);
    setToday(j.today);
  }, []);
  useEffect(() => {
    load();
    loadLeave();
  }, [load, loadLeave]);

  const saveTotal = async (staffId: number, v: string, asOf?: string) => {
    setError(null);
    const r = await fetch('/api/garden-schedule/leave', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ staffId, total: v === '' ? null : Number(v), asOf }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) setError(j.error ?? '저장하지 못했습니다.');
    loadLeave();
  };

  const send = async (method: 'POST' | 'PATCH', body: unknown) => {
    setError(null);
    const r = await fetch(api, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) setError(j.error ?? '저장하지 못했습니다.');
    await load(); // 실패해도 다시 읽어 화면을 서버 값으로 되돌린다
    return r.ok;
  };

  if (!rows) return error ? <p className="m-0 text-body ta-tone-bad">{error}</p> : <p className="m-0 text-body text-muted-foreground">불러오는 중…</p>;

  const inStore = rows.filter((r) => store === 'all' || r.stores.includes(store));
  const list = inStore.filter((r) => status === 'all' || (status === 'active' ? r.active : !r.active));
  const activeCount = inStore.filter((r) => r.active).length;
  // 묶음 — 업무 지정은 관리자이거나 내리는 사람을 고칠 수 있는 사람에게, 권한은 관리자에게만
  const groups: { id: Group; label: string }[] = [
    { id: 'basic', label: '기본' },
    { id: 'work', label: '근로' },
    ...(admin || brew.allowed ? [{ id: 'duty' as Group, label: '업무 지정' }] : []),
    ...(admin ? [{ id: 'perm' as Group, label: '권한' }] : []),
  ];
  // 권한 확인이 끝나기 전에는 주소로 지정한 묶음을 그대로 두고, 끝났는데 볼 수 없는 묶음이면 기본으로
  const settled = ctl.isAdmin !== null;
  const g: Group = groups.some((x) => x.id === group) || !settled ? group : 'basic';
  const hb = g === 'basic' ? '' : 'hidden';
  const hw = g === 'work' ? '' : 'hidden';
  const linkedIds = new Set(rows.map((r) => r.userId).filter((x): x is string => !!x));

  return (
    <div className="space-y-6">
    {editingTags && <TagListEditor kind={editingTags} items={editingTags === 'role' ? roleDefs : dutyDefs} onSaved={load} onClose={() => setEditingTags(null)} />}
    <SignupRequests onChanged={load} />
    <section className="ta-panel space-y-6">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <SegmentControl
          ariaLabel="재직 상태"
          items={[
            { id: 'active', label: `재직 ${activeCount}` },
            { id: 'left', label: `퇴사 ${inStore.length - activeCount}` },
            { id: 'all', label: '전체' },
          ]}
          value={status}
          onSelect={(id) => setStatus(id as StatusFilter)}
        />
        <SegmentControl
          ariaLabel="근무 지점"
          items={[{ id: 'all', label: '전 지점' }, ...STORES.map((s) => ({ id: s.id, label: s.short }))]}
          value={store}
          onSelect={(id) => setStore(id as 'all' | StoreId)}
        />
        <SegmentControl ariaLabel="묶음" items={groups} value={g} onSelect={(id) => setGroup(id as Group)} />
        <form
          className="ml-auto flex flex-wrap items-center gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await send('POST', { name, homeStore })) setName('');
          }}
        >
          <input aria-label="새 근무자 이름" className="ta-input w-[140px]" placeholder="이름" value={name} onChange={(e) => setName(e.target.value)} />
          <select aria-label="새 근무자 지점" className="ta-input w-[90px]" value={homeStore} onChange={(e) => setHomeStore(e.target.value as StoreId)}>
            {STORES.map((s) => <option key={s.id} value={s.id}>{s.short}</option>)}
          </select>
          <button type="submit" className="ta-btn" disabled={!name.trim()}>추가</button>
        </form>
      </div>

      <p className="m-0 text-caption text-muted-foreground">재직을 끄면 로그인이 막히고 선택지에서 빠집니다.</p>
      {error && <p className="m-0 text-body ta-tone-bad">{error}</p>}

      {(g === 'duty' || g === 'perm') &&
        (admin ? (
          <StaffAccessMatrix mode={g} staff={list} ctl={ctl} brew={brew} />
        ) : g === 'duty' ? (
          // 관리자가 아닌 운영진 — 알림 · 수령 담당은 계정 목록(관리자 전용)이 있어야 해서, 내리는 사람 표만 보인다
          <BrewerSettings standalone />
        ) : null)}

      <div className={`overflow-x-auto ${g === 'basic' || g === 'work' ? '' : 'hidden'}`}>
        <table className={`w-full border-collapse ${g === 'work' ? 'min-w-[1380px]' : 'min-w-[1180px]'}`}>
          <thead>
            <tr className="border-b border-foreground text-left text-caption text-muted-foreground">
              <th className="px-3 py-2 font-normal">이름</th>
              <th className={`${hb} px-3 py-2 font-normal`}>기본 지점</th>
              <th className={`${hb} px-3 py-2 font-normal`}>근무 지점</th>
              <th className={`${hb} px-3 py-2 font-normal`}>
                <span className="flex items-center gap-2">역할 <button type="button" className="underline underline-offset-2 hover:text-foreground" onClick={() => setEditingTags('role')}>편집</button></span>
              </th>
              <th className={`${hb} px-3 py-2 font-normal`}>
                <span className="flex items-center gap-2 whitespace-nowrap">책임 태그 <button type="button" className="underline underline-offset-2 hover:text-foreground" onClick={() => setEditingTags('duty')}>편집</button></span>
              </th>
              <th className={`${hw} whitespace-nowrap px-3 py-2 font-normal`}>고용 형태 · 주 시간</th>
              <th className={`${hw} whitespace-nowrap px-3 py-2 font-normal`}>시급(원)</th>
              <th className={`${hw} px-3 py-2 font-normal`}>입사일</th>
              <th className={`${hw} px-3 py-2 font-normal`}>연차 총/잔여(개)</th>
              <th className={`${hw} whitespace-nowrap px-3 py-2 font-normal`}>마지막 근무</th>
              <th className={`${hb} px-3 py-2 font-normal`}>계정</th>
              <th className={`${hb} px-3 py-2 font-normal`}>재직</th>
            </tr>
          </thead>
          <tbody>
            {list.map((s) => (
              <tr key={s.id} className="border-t border-border text-body">
                <td className="px-3 py-2">
                  {/* key 에 이름을 넣어 저장 실패 시 서버 값으로 다시 그린다 */}
                  <input
                    key={s.name}
                    aria-label={`${s.name} 이름`}
                    className="ta-input w-[140px]"
                    defaultValue={s.name}
                    onBlur={(e) => {
                      const v = e.target.value.trim();
                      if (v && v !== s.name) send('PATCH', { id: s.id, name: v });
                      else e.target.value = s.name;
                    }}
                  />
                </td>
                <td className={`${hb} px-3 py-2`}>
                  <select aria-label={`${s.name} 지점`} className="ta-input w-[90px]" value={s.homeStore} onChange={(e) => send('PATCH', { id: s.id, homeStore: e.target.value })}>
                    {STORES.map((x) => <option key={x.id} value={x.id}>{x.short}</option>)}
                  </select>
                </td>
                <td className={`${hb} px-3 py-2`}>
                  {/* 근무 지점 — 고른 지점의 근무표에 행으로 나온다. 기본 지점은 고정 */}
                  <StoreToggles name={s.name} stores={s.stores} homeStore={s.homeStore} onChange={(stores) => send('PATCH', { id: s.id, stores })} />
                </td>
                <td className={`${hb} px-3 py-2`}>
                  {/* 역할 토글 — 여러 개 선택. 시간대별 인원의 역할 줄이 이 값을 읽는다 */}
                  <div className="ta-seg" role="group" aria-label={`${s.name} 역할`}>
                    {roleDefs.map((r) => {
                      const on = s.roles.includes(r.key);
                      return (
                        <button
                          key={r.key}
                          type="button"
                          aria-pressed={on}
                          className={`ta-seg-item px-2 text-caption ${on ? 'ta-seg-on' : ''}`}
                          onClick={() => send('PATCH', { id: s.id, roles: on ? s.roles.filter((k) => k !== r.key) : [...s.roles, r.key] as StaffRole[] })}
                        >
                          {r.label}
                        </button>
                      );
                    })}
                  </div>
                </td>
                <td className={`${hb} px-3 py-2`}>
                  {/* 체크리스트 책임자 자동 선정에 쓴다 */}
                  <select aria-label={`${s.name} 책임 태그`} className="ta-input w-[120px]" value={s.dutyTag ?? ''} onChange={(e) => send('PATCH', { id: s.id, dutyTag: e.target.value || null })}>
                    <option value="">없음</option>
                    {dutyDefs.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
                  </select>
                </td>
                <td className={`${hw} px-3 py-2`}>
                  {/* 파트타임이면 주 소정근로시간으로 법정 연차를 비례 계산한다 */}
                  <span className="flex items-center gap-2">
                    <select aria-label={`${s.name} 고용 형태`} className="ta-input w-[104px]" value={s.employment} onChange={(e) => send('PATCH', { id: s.id, employment: e.target.value as Employment })}>
                      {(Object.keys(EMPLOYMENT_LABEL) as Employment[]).map((k) => <option key={k} value={k}>{EMPLOYMENT_LABEL[k]}</option>)}
                    </select>
                    {s.employment === 'part_time' && (
                      <>
                      <input
                        key={`${s.id}-${s.weeklyHours ?? ''}`}
                        aria-label={`${s.name} 주 소정근로시간`}
                        type="number"
                        step="0.5"
                        min="1"
                        max="60"
                        placeholder="주 h"
                        className="ta-input w-[72px] tabular"
                        defaultValue={s.weeklyHours ?? ''}
                        onBlur={(e) => {
                          const v = e.target.value === '' ? null : Number(e.target.value);
                          if (v !== s.weeklyHours) send('PATCH', { id: s.id, weeklyHours: v });
                        }}
                      />
                      {s.weeklyHours == null && s.suggestedWeeklyHours != null && (
                        <button type="button" className="whitespace-nowrap text-caption text-muted-foreground underline underline-offset-2 hover:text-foreground" title="최근 4주 계획 근무의 주 평균" onClick={() => send('PATCH', { id: s.id, weeklyHours: s.suggestedWeeklyHours })}>
                          최근 4주 평균 {s.suggestedWeeklyHours}h 적용
                        </button>
                      )}
                      </>
                    )}
                  </span>
                </td>
                <td className={`${hw} px-3 py-2`}>
                  {/* 월 집계 예상 인건비용 — 비우면 집계에 금액이 안 나온다 */}
                  <input
                    key={`${s.id}-wage-${s.hourlyWage ?? ''}`}
                    aria-label={`${s.name} 시급`}
                    type="number"
                    step="10"
                    min="0"
                    placeholder="–"
                    className="ta-input w-[96px] tabular"
                    defaultValue={s.hourlyWage ?? ''}
                    onBlur={(e) => {
                      const v = e.target.value === '' ? null : Number(e.target.value);
                      if (v !== s.hourlyWage) send('PATCH', { id: s.id, hourlyWage: v });
                    }}
                  />
                </td>
                <td className={`${hw} px-3 py-2`}>
                  <input
                    key={s.joinedOn ?? ''}
                    aria-label={`${s.name} 입사일`}
                    type="date"
                    className="ta-input w-[150px] tabular"
                    defaultValue={s.joinedOn ?? ''}
                    onBlur={(e) => {
                      const v = e.target.value || null;
                      if (v !== s.joinedOn) send('PATCH', { id: s.id, joinedOn: v });
                    }}
                  />
                </td>
                <td className={`${hw} px-3 py-2`}>
                  {(() => {
                    const bal = balances.find((b) => b.staffId === s.id);
                    const remaining = leaveRemaining(bal?.total ?? null, bal?.asOf ?? null, leaveRecs.filter((r) => r.staffId === s.id));
                    // 입사일 기준 법정 발생분 — 총개수·기준일이 다르면 '적용' 버튼(주 40시간·개근 가정)
                    const stat = s.joinedOn && today ? statutoryLeave(s.joinedOn, today, s.employment === 'part_time' ? s.weeklyHours : null) : null;
                    const needHours = s.employment === 'part_time' && s.weeklyHours == null;
                    const differs = stat && (bal?.total !== stat.days || bal?.asOf !== stat.asOf);
                    return (
                      <span className="flex flex-col gap-1">
                      <span className="flex items-center gap-2 tabular">
                        <input
                          key={`${s.id}-${bal?.total ?? ''}`}
                          aria-label={`${s.name} 총 연차`}
                          type="number"
                          step="0.5"
                          min="0"
                          className="ta-input w-[72px] tabular"
                          defaultValue={bal?.total ?? ''}
                          onBlur={(e) => {
                            if (e.target.value !== String(bal?.total ?? '')) saveTotal(s.id, e.target.value);
                          }}
                        />
                        <span className={remaining != null && remaining < 0 ? 'ta-tone-bad' : 'text-muted-foreground'}>/ {remaining ?? '–'}</span>
                        {bal && remaining != null && remaining > 0 && (() => {
                          const exp = leaveExpiry(bal.asOf);
                          const left = today ? Math.round((Date.parse(exp) - Date.parse(today)) / 86400000) : 999;
                          return <span className={`whitespace-nowrap text-caption ${left <= 30 ? 'ta-tone-warn' : 'text-muted-foreground'}`} title="기준일로부터 1년">{exp.slice(2).replace(/-/g, '.')} 소멸{left <= 30 && left >= 0 ? ` D-${left}` : left < 0 ? ' 지남' : ''}</span>;
                        })()}
                      </span>
                      {stat && (
                        <span className="flex items-center gap-2 whitespace-nowrap text-caption text-muted-foreground" title="근로기준법 60조 · 주 40시간 통상근로자·개근 가정. 단시간 근로자는 비례 계산이 필요합니다.">
                          법정 {stat.days}개{stat.ratio < 1 && ` (${stat.fullDays}×${s.weeklyHours}/40)`}{needHours && ' · 주 시간 입력 시 비례'} · {stat.basis === 'monthly' ? `입사 ${stat.months}개월` : `${Math.floor(stat.months / 12) + 1}년차`} · 기준 {stat.asOf.slice(2).replace(/-/g, '.')}
                          {differs && <button type="button" className="underline underline-offset-2 hover:text-foreground" onClick={() => saveTotal(s.id, String(stat.days), stat.asOf)}>적용</button>}
                        </span>
                      )}
                      </span>
                    );
                  })()}
                </td>
                <td className={`${hw} whitespace-nowrap px-3 py-2 tabular`}>
                  <span className="text-muted-foreground">{s.lastWorked ?? '–'}</span>
                  {needsActiveCheck(s.active, s.lastWorked, today) && <span className="ml-2 text-caption ta-tone-warn">재직 확인</span>}
                </td>
                <td className={`${hb} px-3 py-2`}>
                  {/* 체크리스트 담당 판정의 기준. 이름이 같은 계정을 맨 위에 제안한다 */}
                  <select
                    aria-label={`${s.name} 연결 계정`}
                    className="ta-input w-[220px]"
                    value={s.userId ?? ''}
                    onChange={(e) => send('PATCH', { id: s.id, userId: e.target.value || null })}
                  >
                    <option value="">연결 안 함</option>
                    {s.account === 'roster' && s.userId && <option value={s.userId}>교육 명부(로그인 불가)</option>}
                    {accounts
                      .filter((a) => a.linkedStaffId == null || a.linkedStaffId === s.id)
                      .sort((a, b) => Number(b.name === s.name) - Number(a.name === s.name))
                      .map((a) => <option key={a.userId} value={a.userId}>{a.label}{a.name === s.name && !s.userId ? ' · 이름 같음' : ''}</option>)}
                  </select>
                </td>
                <td className={`${hb} px-3 py-2`}>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={s.active}
                      onChange={(e) => {
                        const active = e.target.checked;
                        // 로그인이 걸린 변경만 한 번 더 확인한다
                        if (!active && s.account === 'login' && !window.confirm(`${s.name}님을 퇴사 처리할까요? 로그인이 바로 막히고, 지난 기록은 '${s.name}(퇴사)'로 남습니다.`)) return;
                        send('PATCH', { id: s.id, active });
                      }}
                    />
                    <span className={s.active ? '' : 'text-muted-foreground'}>{s.active ? '재직' : '퇴사'}</span>
                  </label>
                </td>
              </tr>
            ))}
            {!list.length && (
              <tr className="border-t border-border">
                <td colSpan={12} className="px-3 py-4 text-body text-muted-foreground">해당하는 근무자가 없습니다.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
    {admin && (
      <section className="ta-panel">
        <AccountsView ctl={ctl} hub excludeIds={linkedIds} />
      </section>
    )}
    </div>
  );
}
