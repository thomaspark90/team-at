'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { COST_NATURE_LABEL, describeCostNature, nextCostNature, type CostNature } from '@/lib/finance/costNature';

export interface ManagedCat {
  id: number;
  type: string;
  name: string;
  parent_id: number | null;
  active: boolean;
  pinned: boolean;
  sort: number;
  vat_taxable: boolean;
  cost_nature: CostNature | null; // 고정비/변동비 — null 이면 상위 상속(지표·BEP가 사용)
}

// 과세/면세 토글을 노출할 타입 (손익에서 순액 대상이 되는 매출·비용)
const VAT_TYPES = ['revenue', 'cogs', 'sga'];
// 고정/변동 토글을 노출할 타입 (지출 성격 — 지표 '고정비·변동비'와 손익분기가 읽는다)
const NATURE_TYPES = ['cogs', 'sga'];
const CAT_COLS = 'id,type,name,parent_id,active,pinned,sort,vat_taxable,cost_nature';

// 이름으로 동작을 판별하는 시스템 계정 — 이름 변경·삭제 금지(카드/영수증/분할/대체 정산 로직이 깨진다)
const SYSTEM_NAMES = ['카드대금정산', '영수증분해', '건별분할', '쿠팡대체', '네이버페이대체'];
const isSystem = (name: string) => SYSTEM_NAMES.includes(name);

const TYPE_LABEL: Record<string, string> = {
  revenue: '매출',
  cogs: '재료비(원가)',
  sga: '판매관리비',
  non_operating: '영업외',
  excluded: '손익 제외',
};
const GROUPS = [
  { title: '📥 입금 (들어오는 돈)', hint: '매출과 영업외수익', types: ['revenue', 'non_operating'] },
  { title: '📤 출금 (나가는 돈)', hint: '재료비·판매관리비·자본적지출 등', types: ['cogs', 'sga', 'excluded'] },
];

export default function CategoryManager({ initial }: { initial: ManagedCat[] }) {
  const [cats, setCats] = useState<ManagedCat[]>(initial);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newName, setNewName] = useState<Record<string, string>>({});
  const [adding, setAdding] = useState<string | null>(null);
  const [dragId, setDragId] = useState<number | null>(null);
  const [overId, setOverId] = useState<number | null>(null);
  // 이름 변경(2026-08-17 대표 요청) — 거래는 category_id로 연결되어 있어 이름을 바꾸면
  // 이전에 분류한 거래·손익·리포트 전부 새 이름으로 자동 반영된다(소급 수정 불필요).
  const [editId, setEditId] = useState<number | null>(null);
  const [editVal, setEditVal] = useState('');

  const label = (c: ManagedCat) => {
    const p = cats.find((x) => x.id === c.parent_id);
    return p ? `${p.name} › ${c.name}` : c.name;
  };
  const catMap = new Map(cats.map((c) => [c.id, c]));

  async function patch(id: number, change: Partial<ManagedCat>) {
    setBusy(id);
    setError(null);
    const supabase = createClient();
    const { error } = await supabase.schema('finance').from('categories').update(change).eq('id', id);
    if (error) setError(error.message);
    else setCats((list) => list.map((c) => (c.id === id ? { ...c, ...change } : c)));
    setBusy(null);
  }

  async function rename(c: ManagedCat) {
    const name = editVal.trim();
    if (!name || name === c.name) {
      setEditId(null);
      return;
    }
    // '미상' 파킹은 이름 포함으로 감지(ClassifyPanel·pnl) — 미상이 빠지는 이름이면 기능이 꺼짐을 경고
    if (c.name.includes('미상') && !name.includes('미상')) {
      const ok = window.confirm(
        `'${c.name}' → '${name}' — 새 이름에 '미상'이 없으면 용도 불명 보류(미상 버튼·미상 모아보기) 기능이 이 계정과 연결이 끊겨요.\n계속할까요?`
      );
      if (!ok) return;
    }
    await patch(c.id, { name });
    setEditId(null);
  }

  // 기존 항목을 그대로 베껴 바로 아래에 새 항목을 만든다. 이름만 '… 사본'으로 바꿔 넣고
  // 곧바로 이름 변경 모드로 들어가 원하는 이름을 타이핑하면 되게 한다.
  async function duplicate(c: ManagedCat) {
    setBusy(c.id);
    setError(null);
    const supabase = createClient();

    // (type,name)이 DB 유니크라 같은 타입 안에서 안 겹치는 이름을 먼저 만든다
    const taken = new Set(cats.filter((x) => x.type === c.type).map((x) => x.name));
    const base = `${c.name} 사본`;
    let name = base;
    for (let i = 2; taken.has(name); i++) name = `${base} ${i}`;

    // 원본 바로 아래에 놓을 sort — 뒷항목과 사이에 여유가 있으면 중간값, 없으면 동값(배열 뒤에 붙어 원본 다음에 그려짐)
    const next = cats
      .filter((x) => x.type === c.type && x.sort > c.sort)
      .reduce<number | null>((min, x) => (min == null || x.sort < min ? x.sort : min), null);
    const sort = next == null ? c.sort + 10 : next - c.sort >= 2 ? Math.floor((c.sort + next) / 2) : c.sort;

    // in_pnl(손익 포함 여부)은 이 화면 목록에 없어서 원본 값을 읽어 그대로 복사한다
    const { data: src } = await supabase
      .schema('finance')
      .from('categories')
      .select('in_pnl')
      .eq('id', c.id)
      .single();

    const { data, error } = await supabase
      .schema('finance')
      .from('categories')
      .insert({
        type: c.type,
        name,
        parent_id: c.parent_id,
        active: c.active,
        pinned: false,
        vat_taxable: c.vat_taxable,
        cost_nature: c.cost_nature,
        in_pnl: (src as { in_pnl?: boolean } | null)?.in_pnl ?? true,
        sort,
      })
      .select(CAT_COLS)
      .single();
    if (error) setError(`복제 실패: ${error.message}`);
    else if (data) {
      const created = data as ManagedCat;
      setCats((list) => [...list, created]);
      setEditId(created.id);
      setEditVal(created.name);
    }
    setBusy(null);
  }

  async function remove(id: number) {
    if (!window.confirm('이 계정과목을 삭제할까요? (이 항목으로 분류된 거래가 있으면 삭제되지 않아요 — 그럴 땐 비활성만 하세요)')) return;
    setBusy(id);
    setError(null);
    const supabase = createClient();
    const { error } = await supabase.schema('finance').from('categories').delete().eq('id', id);
    if (error) setError('삭제 실패: 이 항목으로 분류된 거래가 있어요. 대신 "활성"을 꺼서 숨기세요.');
    else setCats((list) => list.filter((c) => c.id !== id));
    setBusy(null);
  }

  async function add(type: string) {
    const name = (newName[type] || '').trim();
    if (!name) return;
    setAdding(type);
    setError(null);
    const supabase = createClient();
    const maxSort = Math.max(0, ...cats.filter((c) => c.type === type).map((c) => c.sort));
    const { data, error } = await supabase
      .schema('finance')
      .from('categories')
      .insert({ type, name, sort: maxSort + 10 })
      .select(CAT_COLS)
      .single();
    if (error) setError(error.message);
    else if (data) {
      setCats((list) => [...list, data as ManagedCat]);
      setNewName((m) => ({ ...m, [type]: '' }));
    }
    setAdding(null);
  }

  // 드래그로 같은 타입 내 순서 재배열 → sort 재할당 + DB 저장
  async function reorder(type: string, targetId: number) {
    const dragging = dragId;
    setDragId(null);
    setOverId(null);
    if (dragging == null || dragging === targetId) return;
    const list = cats.filter((c) => c.type === type).sort((a, b) => a.sort - b.sort);
    const from = list.findIndex((c) => c.id === dragging);
    const to = list.findIndex((c) => c.id === targetId);
    if (from < 0 || to < 0) return; // 다른 타입으로 드롭 시 무시

    const arr = [...list];
    const [moved] = arr.splice(from, 1);
    arr.splice(to, 0, moved);
    const updates = arr.map((c, i) => ({ id: c.id, sort: (i + 1) * 10 }));
    setCats((prev) =>
      prev.map((c) => {
        const u = updates.find((x) => x.id === c.id);
        return u ? { ...c, sort: u.sort } : c;
      })
    );
    const supabase = createClient();
    const results = await Promise.all(
      updates.map((u) => supabase.schema('finance').from('categories').update({ sort: u.sort }).eq('id', u.id))
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) setError(`순서 저장 실패: ${failed.error.message}`);
  }

  return (
    <div className="flex flex-col gap-14">
      <p className="text-body text-muted-foreground">
        왼쪽 <b>손잡이(⠿)를 드래그</b>해 순서를 바꿔요. <b>이름을 클릭</b>하면 ⭐즐겨찾기로 지정돼 분류 드롭다운 맨 위 &ldquo;자주 쓰는&rdquo;에 떠요. <b>이름 변경</b>으로 계정 이름을 바꾸면 이전에 분류해둔 거래·손익에도 새 이름이 그대로 반영돼요. <b>복제</b>는 같은 설정(상위·과세·활성)으로 바로 아래에 새 항목을 만들어요 — 이름만 바꿔 쓰면 돼요. <b>활성</b>을 끄면 숨겨져요. <b>과세/면세</b>는 손익 계산 기준 — 과세 항목은 대시보드에서 공급가액(÷1.1)으로 순액 처리돼요(인건비·이자·수도·세금 등 면세는 그대로).
      </p>
      {error && <div className="text-body ta-tone-bad">⚠️ {error}</div>}

      {GROUPS.map((group) => (
        <div key={group.title} className="flex flex-col gap-8">
          <div>
            <h2 className="text-title tracking-[-0.3px] text-foreground">{group.title}</h2>
            <p className="mt-0.5 text-caption text-muted-foreground">{group.hint}</p>
          </div>

          {group.types.map((type) => {
            const list = cats.filter((c) => c.type === type).sort((a, b) => a.sort - b.sort);
            return (
              <div key={type}>
                <h3 className="mb-2 text-caption uppercase tracking-[0.06em] text-muted-foreground">{TYPE_LABEL[type]}</h3>
                <div className="overflow-hidden rounded-md border border-border bg-background">
                  {list.map((c) => (
                    <div
                      key={c.id}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (overId !== c.id) setOverId(c.id);
                      }}
                      onDrop={() => reorder(type, c.id)}
                      className={`flex flex-wrap items-center gap-[10px] px-[14px] py-[6px] ${overId === c.id ? 'border-t-2 border-foreground' : 'border-t border-border'} ${c.pinned ? 'bg-muted' : 'bg-background'} ${!c.active ? 'opacity-55' : dragId === c.id ? 'opacity-40' : ''}`}
                    >
                      <span
                        draggable
                        onDragStart={() => setDragId(c.id)}
                        onDragEnd={() => {
                          setDragId(null);
                          setOverId(null);
                        }}
                        title="드래그해서 순서 변경"
                        className="cursor-grab select-none text-title leading-none text-muted-foreground"
                      >
                        ⠿
                      </span>
                      {editId === c.id ? (
                        // 이름 변경 모드 — 저장하면 이전에 분류한 거래에도 새 이름이 그대로 반영된다(id 연결)
                        <span className="flex flex-[1_1_200px] items-center gap-2">
                          <input
                            value={editVal}
                            onChange={(e) => setEditVal(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') rename(c);
                              if (e.key === 'Escape') setEditId(null);
                            }}
                            autoFocus
                            className="ta-input flex-1 text-body"
                          />
                          <button
                            onClick={() => rename(c)}
                            disabled={busy === c.id || !editVal.trim()}
                            className="ta-btn-primary whitespace-nowrap text-caption"
                          >
                            {busy === c.id ? '저장 중…' : '저장'}
                          </button>
                          <button onClick={() => setEditId(null)} className="ta-btn whitespace-nowrap text-caption">
                            취소
                          </button>
                        </span>
                      ) : (
                        <span
                          onClick={() => busy !== c.id && patch(c.id, { pinned: !c.pinned })}
                          title="클릭하면 즐겨찾기(상위노출) 토글"
                          className="flex-[1_1_200px] cursor-pointer select-none text-body text-foreground"
                        >
                          {c.pinned && <span>⭐ </span>}
                          {c.parent_id && <span className="text-muted-foreground">└ </span>}
                          {label(c)}
                        </span>
                      )}
                      {isSystem(c.name) && (
                        <span
                          title="카드·영수증·분할·대체 정산에 쓰이는 계정이라 이름을 바꾸거나 지울 수 없어요"
                          className="whitespace-nowrap rounded-md border border-border px-2 py-1 text-caption text-muted-foreground"
                        >
                          ⚙ 시스템 계정
                        </span>
                      )}
                      {!isSystem(c.name) && editId !== c.id && (
                        <button
                          onClick={() => {
                            setEditId(c.id);
                            setEditVal(c.name);
                          }}
                          disabled={busy === c.id}
                          title="이름을 바꿔요 — 이전에 이 계정으로 분류한 거래에도 새 이름이 그대로 반영돼요"
                          className="whitespace-nowrap rounded-md border border-border px-3 py-1 text-caption text-muted-foreground hover:text-foreground"
                        >
                          이름 변경
                        </button>
                      )}
                      {VAT_TYPES.includes(c.type) && (
                        <button
                          onClick={() => patch(c.id, { vat_taxable: !c.vat_taxable })}
                          disabled={busy === c.id}
                          title="부가세 과세 여부 — 과세면 손익에서 공급가액(총액÷1.1)으로 순액 처리, 면세는 그대로"
                          className={`whitespace-nowrap rounded-md border px-3 py-1 text-caption ${c.vat_taxable ? 'border-border text-foreground' : 'border-transparent bg-muted text-muted-foreground'}`}
                        >
                          {c.vat_taxable ? '과세' : '면세'}
                        </button>
                      )}
                      {NATURE_TYPES.includes(c.type) &&
                        (() => {
                          // 자기 값이면 진하게, 상위에서 상속이면 흐리게 '(상위)' 표기, 둘 다 없으면 '미확정'
                          const d = describeCostNature(c, catMap);
                          const text = d.nature ? `${COST_NATURE_LABEL[d.nature]}${d.inherited ? ' (상위)' : ''}` : '고정/변동 미확정';
                          return (
                            <button
                              onClick={() => patch(c.id, { cost_nature: nextCostNature(c.cost_nature) })}
                              disabled={busy === c.id}
                              title="고정비/변동비 구분 — 지표 '고정비·변동비'와 손익분기(BEP)가 읽어요. 클릭: 미지정 → 고정 → 변동 → 미지정(상위 상속)"
                              className={`whitespace-nowrap rounded-md border px-3 py-1 text-caption ${d.nature && !d.inherited ? 'border-border text-foreground' : 'border-transparent bg-muted text-muted-foreground'}`}
                            >
                              {text}
                            </button>
                          );
                        })()}
                      <button
                        onClick={() => patch(c.id, { active: !c.active })}
                        disabled={busy === c.id}
                        className={`whitespace-nowrap rounded-md border px-3 py-1 text-caption ${c.active ? 'border-transparent bg-primary text-primary-foreground' : 'border-border text-muted-foreground'}`}
                      >
                        {c.active ? '활성' : '비활성'}
                      </button>
                      {!isSystem(c.name) && editId !== c.id && (
                        <button
                          onClick={() => duplicate(c)}
                          disabled={busy === c.id}
                          title="같은 설정(상위·과세·활성)으로 바로 아래에 새 항목을 만들어요 — 이름만 바꿔 쓰면 돼요"
                          className="whitespace-nowrap rounded-md border border-border px-3 py-1 text-caption text-muted-foreground hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          복제
                        </button>
                      )}
                      <button
                        onClick={() => remove(c.id)}
                        disabled={busy === c.id || isSystem(c.name)}
                        title={isSystem(c.name) ? '시스템 계정은 삭제할 수 없어요' : undefined}
                        className="whitespace-nowrap rounded-md border border-border px-3 py-1 text-caption text-muted-foreground hover:bg-tone-bad/70 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:text-muted-foreground"
                      >
                        삭제
                      </button>
                    </div>
                  ))}
                  <div className="flex gap-2 border-t border-border bg-muted px-[14px] py-[10px]">
                    <input
                      value={newName[type] || ''}
                      onChange={(e) => setNewName((m) => ({ ...m, [type]: e.target.value }))}
                      onKeyDown={(e) => e.key === 'Enter' && add(type)}
                      placeholder={`${TYPE_LABEL[type]} 항목 추가…`}
                      className="ta-input flex-1 text-body"
                    />
                    <button
                      onClick={() => add(type)}
                      disabled={adding === type || !(newName[type] || '').trim()}
                      className="ta-btn-primary text-body"
                    >
                      {adding === type ? '추가 중…' : '+ 추가'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
