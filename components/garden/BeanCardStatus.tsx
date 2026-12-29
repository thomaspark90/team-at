'use client';

import { useEffect, useState } from 'react';
import { STORES } from '@/lib/types';
import { fmtDate } from '@/lib/garden/format';
import { fetchMyAccess } from '@/lib/access/tab-access-client';
import { CARD_GROUP_OF, daysSince, type CardGroup, type CardStatusRow } from '@/lib/garden/card-status';

// 원두카드 요청 현황 창 (2026-12-26 대표 지시) — 필터커피 맨 윗줄과 가든 홈 참고 칸의 [원두카드 현황]이 연다.
// 홈에도 두는 이유: 필터커피 화면 권한이 없는 계정(지점 매니저 일부)도 요청 여부는 볼 수 있어야 해서.
// "이 원두, 디자이너에게 요청 갔나?"를 디자이너 · 대표 · 지점 매니저가 같은 화면에서 확인한다.
// 요청은 수령한 사람이 [원두카드 요청하기]를 누를 때만 나가서, 수령을 건너뛴 원두는 조용히 빠진다 —
// 그래서 '요청 전' 묶음을 맨 위에 두고 어디서 멈췄는지(수령 전 · 영문명 미확정 · 요청만 남음)를 적는다.
// 읽기 전용 — 요청·완료 표시는 기존 창(수령 · 원두카드 화면)에서 한다. 판정은 lib/garden/card-status.ts.

type Row = CardStatusRow; // requestedBy · doneBy 는 API 가 이름으로 바꿔 준다
type Data = { rows: Row[]; assignees: string[] };

const GROUPS: { key: CardGroup; title: string; empty?: string }[] = [
  { key: 'todo', title: '요청 전', empty: '요청이 안 간 원두가 없어요.' },
  { key: 'requested', title: '요청함 · 제작 중', empty: '제작 중인 원두카드가 없어요.' },
  { key: 'done', title: '인쇄 완료' },
  { key: 'none', title: '요청하지 않는 원두' },
];

const storeLabel = (id: Row['store']) => STORES.find((s) => s.id === id)?.short ?? null;

/** 줄 오른쪽 상태 문구 — [굵은 한마디, 덧붙임] */
function statusOf(r: Row): [string, string | null] {
  switch (r.stage) {
    case 'notReceived':
      return ['수령 전', '앱에서 수령해야 요청할 수 있어요'];
    case 'needEn':
      return ['영문명 미확정', '수령에서 봉투 표기로 확정해야 요청할 수 있어요'];
    case 'ready':
      return ['요청만 남음', '수령 창의 [원두카드 요청하기]를 누르면 나가요'];
    case 'requested': {
      const d = r.requestedAt ? daysSince(r.requestedAt) : 0;
      return [`${r.requestedAt ? fmtDate(r.requestedAt) : ''} 요청`, [r.requestedBy, d === 0 ? '오늘' : `${d}일 지남`].filter(Boolean).join(' · ')];
    }
    case 'done':
      return [`${r.doneAt ? fmtDate(r.doneAt) : ''} 인쇄 완료`, [r.doneBy, r.requestedAt ? `요청 ${fmtDate(r.requestedAt)}` : null].filter(Boolean).join(' · ') || null];
    case 'skipped':
      return ['요청 안 함', '기존 카드 사용'];
    case 'internal':
      return ['카드 없음', '내부 소진용'];
    case 'legacy':
      return ['기록 없음', '요청 절차를 쓰기 전 발주'];
  }
}

function StatusDialog({ canOpenCard, canLedger, onClose }: { canOpenCard: boolean; canLedger: boolean; onClose: () => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch('/api/purchases/card-status', { cache: 'no-store' })
      .then(async (r) => {
        const j = await r.json().catch(() => null);
        if (!r.ok) throw new Error(j?.error ?? '현황을 불러오지 못했어요.');
        if (alive) setData(j as Data);
      })
      .catch((e) => alive && setError((e as Error).message));
    return () => {
      alive = false;
    };
  }, []);

  // 떠 있는 동안 Esc 로 닫기 · 뒤 화면 스크롤 잠금
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const byGroup = (g: CardGroup) => (data?.rows ?? []).filter((r) => CARD_GROUP_OF[r.stage] === g);

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="원두카드 요청 현황"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
    >
      <div
        className="ta-card max-h-[92vh] w-full overflow-y-auto rounded-b-none sm:rounded-sheet sm:max-w-[640px]"
        onClick={(e) => e.stopPropagation()}
        style={{ display: 'flex', flexDirection: 'column', gap: 24 }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <h2 className="text-title text-foreground" style={{ margin: 0 }}>
              원두카드 요청 현황
            </h2>
            <p className="text-body text-muted-foreground" style={{ margin: '4px 0 0' }}>
              {data
                ? data.assignees.length > 0
                  ? `요청은 ${data.assignees.join(', ')}에게 메일과 앱 알림으로 가요. 수령한 사람이 [원두카드 요청하기]를 눌러야 나갑니다.`
                  : "원두카드 담당자가 지정돼 있지 않아요. 설정 › 항목별 담당자 › '원두카드 제작 요청'을 확인해 주세요."
                : '\u00a0'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-body text-muted-foreground hover:text-foreground"
            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, whiteSpace: 'nowrap' }}
          >
            닫기
          </button>
        </div>

        {error && (
          <p className="text-body ta-error" style={{ margin: 0 }}>
            {error}
          </p>
        )}
        {!data && !error && <p className="text-body text-muted-foreground" style={{ margin: 0 }}>불러오는 중…</p>}

        {data &&
          GROUPS.map((g) => {
            const rows = byGroup(g.key);
            if (rows.length === 0 && !g.empty) return null;
            return (
              <section key={g.key}>
                <p className="ta-label" style={{ margin: '0 0 10px' }}>
                  {g.title} <span className="tabular text-muted-foreground">{rows.length}</span>
                </p>
                {rows.length === 0 ? (
                  <p className="text-body text-muted-foreground" style={{ margin: 0 }}>
                    {g.empty}
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    {rows.map((r, i) => {
                      const [head, sub] = statusOf(r);
                      const todo = g.key === 'todo';
                      return (
                        <div
                          key={r.id}
                          className={i > 0 ? 'fc-shade-t' : ''}
                          style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '4px 18px', flexWrap: 'wrap', padding: i > 0 ? '12px 0 0' : 0, marginTop: i > 0 ? 12 : 0 }}
                        >
                          <div style={{ minWidth: 0, flex: '1 1 240px' }}>
                            <p className={`text-body ${g.key === 'none' ? 'text-muted-foreground' : 'font-medium text-foreground'}`} style={{ margin: 0, wordBreak: 'keep-all' }}>
                              {r.bean}
                            </p>
                            <p className="text-caption tabular text-muted-foreground" style={{ margin: '2px 0 0' }}>
                              {[storeLabel(r.store), `발주 ${fmtDate(r.orderDate)}`, r.roastDate ? `로스팅 ${fmtDate(r.roastDate)}` : null, r.beanEn].filter(Boolean).join(' · ')}
                            </p>
                          </div>
                          <div style={{ textAlign: 'right', marginLeft: 'auto' }}>
                            <p className={`text-body tabular ${todo ? 'font-medium text-foreground' : 'text-foreground'}`} style={{ margin: 0 }}>
                              {head}
                            </p>
                            {sub && (
                              <p className="text-caption text-muted-foreground" style={{ margin: '2px 0 0' }}>
                                {sub}
                              </p>
                            )}
                            {/* 다음 할 일로 바로 가는 길 — 수령 창은 수령 담당에게만 열린다(서버·장부가 판정) */}
                            {todo && canLedger && (
                              <a href={`/garden/filtercoffee?receive=${r.id}`} className="fc-txt on text-caption" style={{ display: 'inline-block', marginTop: 4 }}>
                                수령 창 열기 →
                              </a>
                            )}
                            {g.key === 'requested' && canOpenCard && (
                              <a href={`/garden/beancard?recordId=${r.id}`} className="fc-txt on text-caption" style={{ display: 'inline-block', marginTop: 4 }}>
                                원두카드 화면 →
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}

        {data && (
          <p className="text-caption text-muted-foreground" style={{ margin: 0 }}>
            요청 버튼을 누른 기록을 보여 줍니다. 메일이 받은 편지함에 도착했는지까지는 확인하지 않아요. 인쇄 완료는 담당자가 원두카드 화면에서 표시합니다.
          </p>
        )}
      </div>
    </div>
  );
}

/** 도구 링크 — 누르면 현황 창이 뜬다. 줄마다 붙는 이동 링크는 그 화면 권한이 있는 계정에만 보인다
 *  (수령 창 = 필터커피 탭, 원두카드 화면 = 원두카드 탭 — 실제 차단은 미들웨어) */
export default function BeanCardStatusLink() {
  const [open, setOpen] = useState(false);
  const [tabs, setTabs] = useState<{ ledger: boolean; card: boolean }>({ ledger: false, card: false });
  useEffect(() => {
    fetchMyAccess().then((a) => setTabs({ ledger: a.mine == null || a.mine.includes('recipes'), card: a.mine == null || a.mine.includes('beancard') }));
  }, []);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fc-go"
        style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', font: 'inherit' }}
        title="원두별로 원두카드 요청이 갔는지 · 누가 언제 눌렀는지 · 인쇄가 끝났는지"
      >
        원두카드 현황
      </button>
      {open && <StatusDialog canOpenCard={tabs.card} canLedger={tabs.ledger} onClose={() => setOpen(false)} />}
    </>
  );
}
