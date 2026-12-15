'use client';

import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { OWNER_EMAIL } from '@/lib/finance/access';
import { STORES } from '@/lib/types';
import type { ProfileRole } from '@/lib/account/roles';
import { buildMatrix, OFF_MATRIX_PERMISSIONS, type MatrixColumn, type MatrixGroup, type MatrixGroupId } from '@/lib/access/permission-matrix';
import { allowedSet, type Account, type AccessKind } from './types';
import { useMatrixExtras } from './useMatrixExtras';
import Check, { type MatrixCellState } from '@/components/MatrixCheck';
import Chevron from '@/components/garden/checklist/Chevron';

// 사람 × 권한 표(2026-11-20 대표 지시) — 첫 행 기능, 첫 열 인원, 둘째 열부터 권한.
// 칸을 누르면 바로 저장된다. 화면 출입은 garden_tab_access(onAccess), 그 외는 useMatrixExtras 가 각 저장소에 쓴다.
// 대표 줄은 출입·기능이 항상 켜짐(잠김)이고 알림 담당만 바꿀 수 있다.

type CellState = MatrixCellState;
type View = 'all' | MatrixGroupId;
/** 필터커피 내리는 사람 칸 — 직원 명부가 넘긴다(명부의 사람에 붙는 값이라 계정 권한과 저장 위치가 다르다) */
export type BrewCtl = { state: (a: Account, store: string) => CellState; toggle: (a: Account, store: string) => Promise<void> };
const VIEWS: [View, string][] = [
  ['all', '전체'],
  ['sections', '섹션'],
  ['garden', 'Garden Service'],
  ['studio', 'Staff Meal'],
  ['feature', '기능'],
  ['notify', '알림'],
];

const OWNER: Account = { id: 'owner', kind: 'email', title: '대표', user: null, profile: null };
// 이름 열은 내용 폭만큼만(2026-12-15 대표 지시 — 오른쪽 여백이 커서 설정 칸이 밀려 보였다). width:1% + 줄바꿈 금지로 가장 긴 이름·보조줄에 맞춘다.
const FIRST_W = '1%';
const LINE = '1px solid hsl(var(--border))';
// 2026-12-12 디자인 시스템 v2 표 규칙: 머리 아래는 진한 괘선, 줄 사이는 옅은 선. 표를 감싼 면 · 그림자 없음
const HEAD_LINE = '1px solid hsl(var(--foreground))';

export default function PermissionMatrix({
  accounts,
  roles,
  busyId,
  openId,
  onToggleOpen,
  onAccess,
  onComments,
  externalBadge,
  renderInfo,
  onError,
  groups: groupsProp,
  showOwner = true,
  showViews = true,
  notes = true,
  brew,
}: {
  /** 열 묶음 — 넘기지 않으면 설정 › 계정의 전체 표(buildMatrix) */
  groups?: MatrixGroup[];
  /** 맨 윗줄에 대표 줄을 둘지 */
  showOwner?: boolean;
  /** 묶음 고르기(전체 · 섹션 · …) 줄을 둘지 — 직원 명부는 바깥에서 묶음을 고르므로 끈다 */
  showViews?: boolean;
  /** 표 아래 안내 문구 · '표에서 바꿀 수 없는 권한' */
  notes?: boolean;
  brew?: BrewCtl;
  accounts: Account[];
  roles: ProfileRole[];
  busyId: string | null;
  openId: string | null;
  onToggleOpen: (id: string) => void;
  onAccess: (a: Account, kind: AccessKind, key: string) => void;
  onComments: (a: Account, on: boolean) => void;
  externalBadge: (a: Account) => string | null;
  renderInfo: (a: Account) => ReactNode;
  onError: (msg: string) => void;
}) {
  const [view, setView] = useState<View>('all');
  const [pending, setPending] = useState<string | null>(null);
  const extras = useMatrixExtras(onError);
  const all = useMemo(() => groupsProp ?? buildMatrix(), [groupsProp]);
  const groups = view === 'all' ? all : all.filter((g) => g.id === view);
  const colCount = groups.reduce((n, g) => n + g.subs.reduce((m, s) => m + s.columns.length, 0), 0);
  const rows = showOwner ? [OWNER, ...accounts] : accounts;

  const emailOf = (a: Account) => (a.id === OWNER.id ? OWNER_EMAIL : a.user?.email ?? null);

  const stateOf = (a: Account, c: MatrixColumn): CellState => {
    const s = c.source;
    const owner = a.id === OWNER.id;
    if (s.type === 'brewer') return brew ? brew.state(a, s.store) : 'na';
    if (s.type === 'sections' || s.type === 'tabs' || s.type === 'studioTabs') {
      if (owner) return 'locked';
      return a.user ? (allowedSet(a.user, s.type).has(s.key) ? 'on' : 'off') : 'na';
    }
    if (s.type === 'comments') {
      if (owner) return 'locked';
      return a.profile ? (a.profile.can_view_comments ? 'on' : 'off') : 'na';
    }
    // 대표는 항상 운영진·수령 가능 — 판정 코드가 대표를 먼저 통과시킨다
    if (owner && (s.type === 'editor' || (s.type === 'topic' && s.id === 'beanReceive'))) return 'locked';
    const email = emailOf(a);
    if (!email) return 'na';
    return extras.isOn(email, s) ? 'on' : 'off';
  };

  const click = async (a: Account, c: MatrixColumn, state: CellState) => {
    if (state === 'locked' || state === 'na') return;
    const s = c.source;
    if (s.type === 'brewer') {
      if (!brew) return;
      setPending(`${a.id}|${c.id}`);
      await brew.toggle(a, s.store);
      setPending(null);
      return;
    }
    if (s.type === 'sections' || s.type === 'tabs' || s.type === 'studioTabs') return onAccess(a, s.type, s.key);
    if (s.type === 'comments') return onComments(a, state === 'off');
    const email = emailOf(a);
    if (!email) return;
    setPending(`${a.id}|${c.id}`);
    await extras.toggle(email, s);
    setPending(null);
  };

  const roleLabel = (key: string) => roles.find((r) => r.key === key)?.label ?? key;
  const subLine = (a: Account) => {
    if (a.id === OWNER.id) return '항상 전체 접근 · 알림만 변경 가능';
    const p = a.profile;
    const parts: string[] = [];
    if (p) parts.push(roleLabel(p.role), p.stores.map((s) => STORES.find((x) => x.id === s)?.short ?? s).join('·') || '지점 없음');
    if (p?.status === 'left') parts.push('퇴사');
    else if (p?.roster_only) parts.push('로그인 없음');
    if (a.kind === 'email' && a.user && !a.user.lastSignInAt) parts.push('로그인 기록 없음');
    if (!a.user) parts.push('로그인 계정 없음');
    return parts.join(' · ') + (externalBadge(a) ?? '');
  };

  const sectionOn = (a: Account, g: MatrixGroup) =>
    !g.needsSection || a.id === OWNER.id || !a.user || allowedSet(a.user, 'sections').has(g.needsSection);

  const sticky = (top: number, z = 2): React.CSSProperties => ({ position: 'sticky', top, zIndex: z, background: 'hsl(var(--background))' });

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3" style={{ marginBottom: 14 }}>
        {showViews && (
          <div className="ta-seg">
            {VIEWS.map(([k, label]) => (
              <button key={k} onClick={() => setView(k)} className={`ta-seg-item ${view === k ? 'ta-seg-on' : ''}`}>
                {label}
              </button>
            ))}
          </div>
        )}
        <span className="text-caption text-muted-foreground">
          칸을 누르면 바로 저장돼요{showViews && ' · 묶음을 고르면 그 열만 보여요'}{!extras.loaded && ' · 기능·알림 불러오는 중…'}
        </span>
      </div>

      <div style={{ overflow: 'auto', maxHeight: '76vh' }}>
        <table className="text-caption" style={{ borderCollapse: 'separate', borderSpacing: 0 }}>
          <thead>
            <tr>
              <th
                rowSpan={3}
                className="text-left font-normal text-muted-foreground"
                style={{ ...sticky(0, 4), left: 0, width: FIRST_W, whiteSpace: 'nowrap', padding: '0 12px 10px 14px', verticalAlign: 'bottom', borderBottom: HEAD_LINE, borderRight: LINE }}
              >
                인원 <span className="tabular">· {rows.length}</span>
              </th>
              {groups.map((g) => (
                <th
                  key={g.id}
                  colSpan={g.subs.reduce((n, s) => n + s.columns.length, 0)}
                  className="whitespace-nowrap text-left font-medium text-foreground"
                  style={{ ...sticky(0), height: 32, padding: '0 10px', borderLeft: LINE }}
                >
                  {g.label}
                </th>
              ))}
            </tr>
            <tr>
              {groups.map((g) =>
                g.subs.map((s, i) => (
                  <th
                    key={`${g.id}-${i}`}
                    colSpan={s.columns.length}
                    className="whitespace-nowrap text-left font-normal text-muted-foreground"
                    style={{ ...sticky(32), height: 24, padding: '0 10px', borderLeft: LINE }}
                  >
                    {s.label}
                  </th>
                )),
              )}
            </tr>
            <tr>
              {groups.map((g) =>
                g.subs.map((s) =>
                  s.columns.map((c, i) => (
                    <th
                      key={c.id}
                      title={c.desc ? `${c.label} — ${c.desc}` : c.label}
                      className="font-normal text-foreground"
                      style={{ ...sticky(56), width: 44, minWidth: 44, height: 132, padding: '0 0 10px', verticalAlign: 'bottom', borderBottom: HEAD_LINE, borderLeft: i === 0 ? LINE : undefined }}
                    >
                      <span style={{ writingMode: 'vertical-rl', whiteSpace: 'nowrap' }}>{c.label}</span>
                    </th>
                  )),
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => {
              const owner = a.id === OWNER.id;
              const rowBusy = busyId === a.id;
              return (
                <Fragment key={a.id}>
                  <tr>
                    <td style={{ position: 'sticky', left: 0, zIndex: 1, background: 'hsl(var(--background))', width: FIRST_W, whiteSpace: 'nowrap', padding: '8px 12px 8px 14px', borderBottom: LINE, borderRight: LINE }}>
                      <button
                        type="button"
                        disabled={owner}
                        onClick={() => onToggleOpen(a.id)}
                        className="block text-left text-body text-foreground"
                        style={{ background: 'none', border: 'none', padding: 0, cursor: owner ? 'default' : 'pointer' }}
                        title={owner ? undefined : '눌러서 역할·지점·비밀번호·계정 삭제'}
                      >
                        {a.rowName ?? (a.kind === 'email' && !owner ? a.title.split('@')[0] : a.title)}
                        {!owner && (a.user || a.profile) && (
                          <span
                            className={`ml-2 rounded-full px-2 py-0.5 text-caption ${a.kind === 'email' ? 'bg-muted text-muted-foreground' : 'bg-tone-info text-foreground'}`}
                          >
                            {a.kind === 'simple' ? '간편' : '이메일'}
                          </span>
                        )}
                        {!owner && <Chevron open={openId === a.id} className="ml-1 align-middle text-muted-foreground" />}
                      </button>
                      <span className="block break-keep text-caption text-muted-foreground" style={{ marginTop: 2, whiteSpace: 'normal', maxWidth: 200 }}>
                        {subLine(a)}
                        {rowBusy && ' · 저장 중…'}
                      </span>
                    </td>
                    {groups.map((g) => {
                      const dim = !sectionOn(a, g);
                      return g.subs.map((s) =>
                        s.columns.map((c, i) => {
                          const state = stateOf(a, c);
                          const busy = rowBusy || pending === `${a.id}|${c.id}`;
                          const clickable = state === 'on' || state === 'off';
                          return (
                            <td key={c.id} style={{ padding: 0, textAlign: 'center', borderBottom: LINE, borderLeft: i === 0 ? LINE : undefined }}>
                              <button
                                type="button"
                                disabled={!clickable || busy || dim}
                                onClick={() => void click(a, c, state)}
                                aria-pressed={state === 'on' || state === 'locked'}
                                aria-label={`${a.rowName ?? a.title} · ${c.label}`}
                                title={
                                  dim
                                    ? `${c.label} — 상위 섹션이 꺼져 있어 적용되지 않아요`
                                    : state === 'locked'
                                      ? `${c.label} — 대표는 항상 켜짐`
                                      : state === 'na'
                                        ? `${c.label} — 이 계정에는 지정할 수 없어요`
                                        : c.label
                                }
                                className={clickable && !dim ? 'hover:bg-muted/40' : ''}
                                style={{ width: 44, height: 46, background: 'none', border: 'none', cursor: clickable && !dim ? 'pointer' : 'default', opacity: busy ? 0.4 : 1 }}
                              >
                                <Check state={state} dim={dim} />
                              </button>
                            </td>
                          );
                        }),
                      );
                    })}
                  </tr>
                  {openId === a.id && !owner && (
                    <tr>
                      <td colSpan={colCount + 1} className="bg-muted/40" style={{ padding: 0, borderBottom: LINE }}>
                        {/* 표가 가로로 길어도 정보 칸은 화면 왼쪽에 붙어 있게 */}
                        <div style={{ position: 'sticky', left: 0, width: 'min(680px, 86vw)', padding: '18px 14px 20px' }}>{renderInfo(a)}</div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {notes && (
      <>
      <div className="text-caption text-muted-foreground" style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span>흐린 칸 = 상위 섹션이 꺼져 있어 적용되지 않음 · – = 그 계정에는 지정할 수 없음(로그인 계정 없음 등) · 열 제목에 마우스를 올리면 설명이 보여요.</span>
        <span>원두 수령 담당을 아무도 지정하지 않으면 &lsquo;필터 원두 발주&rsquo; 화면 출입이 있는 사람 누구나 수령을 기재합니다.</span>
        <span>알림 담당이 비어 있는 항목은 원두 재고 수신자 전체에게 갑니다(레시피 등록·수정은 지정한 사람에게만). 표에 없는 외부 이메일 담당자는 가든 설정 › 알림에서 관리합니다.</span>
      </div>

      <details style={{ marginTop: 18 }}>
        <summary className="cursor-pointer text-body text-muted-foreground">표에서 바꿀 수 없는 권한 {OFF_MATRIX_PERMISSIONS.length}가지</summary>
        <ul className="ta-prose text-body text-muted-foreground" style={{ margin: '10px 0 0', paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {OFF_MATRIX_PERMISSIONS.map((p) => (
            <li key={p.label}>
              <span className="text-foreground">{p.label}</span> — {p.rule}
            </li>
          ))}
        </ul>
      </details>
      </>
      )}
    </div>
  );
}
