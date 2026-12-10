'use client';

import { useEffect, useState } from 'react';
import type { SnapshotBeanRow, SnapshotKind } from '@/lib/garden/snapshot-restore';
import { toast } from '@/components/Toast';

// 필터커피 타임머신 (2026-12-10 대표 지시) — 왼쪽: 백업 목록(매주 일요일 밤 · 수동 · 삭제 직전 사본), 오른쪽: 고른 백업의 원두.
// 지금 비어 있는 레시피 자리 · 없는 발주 · 없는 추출 평가만 되살린다 — 지금 있는 기록은 건드리지 않는다.
// 저장·계산은 lib/garden/snapshots.ts · lib/garden/snapshot-restore.ts, API 는 /api/garden-backups.

interface Entry {
  path: string;
  kind: SnapshotKind;
  takenAt: string;
  size: number;
}
interface Detail {
  takenAt: string;
  kind: SnapshotKind;
  note: string | null;
  beans: SnapshotBeanRow[];
}

const KIND_LABEL: Record<SnapshotKind, string> = { weekly: '주간', manual: '수동', 'before-delete': '삭제 직전' };
const when = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + 9 * 3600_000).toISOString();
  return `${d.slice(0, 10).replaceAll('-', '.')} ${d.slice(11, 16)}`;
};
const missingOf = (b: SnapshotBeanRow) => b.missingRecipes + b.missingPurchases + b.missingFeedback;
const missingText = (b: SnapshotBeanRow) =>
  [b.missingRecipes && `레시피 ${b.missingRecipes}`, b.missingPurchases && `발주 ${b.missingPurchases}`, b.missingFeedback && `평가 ${b.missingFeedback}`]
    .filter(Boolean)
    .join(' · ');

export default function GardenBackups() {
  const [list, setList] = useState<Entry[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [busy, setBusy] = useState<string | null>(null); // 진행 중인 동작 — 'backup' 또는 beanKey
  const [onlyMissing, setOnlyMissing] = useState(true);

  const loadList = () =>
    fetch('/api/garden-backups', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j) => setList(j.snapshots as Entry[]))
      .catch(() => setList([]));
  const loadDetail = (path: string) => {
    setDetail(null);
    fetch(`/api/garden-backups?path=${encodeURIComponent(path)}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j) => setDetail(j as Detail))
      .catch(() => toast('백업을 열지 못했어요.', 'error'));
  };
  useEffect(() => {
    loadList();
  }, []);
  useEffect(() => {
    if (picked) loadDetail(picked);
  }, [picked]);

  const backupNow = async () => {
    setBusy('backup');
    const res = await fetch('/api/garden-backups', { method: 'POST' }).catch(() => null);
    setBusy(null);
    if (!res?.ok) return toast('백업하지 못했어요.', 'error');
    toast('지금 상태를 백업했어요.');
    loadList();
  };

  const restore = async (b: SnapshotBeanRow) => {
    if (!picked) return;
    setBusy(b.beanKey);
    const res = await fetch('/api/garden-backups/restore', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: picked, beanKey: b.beanKey }),
    }).catch(() => null);
    setBusy(null);
    const j = await res?.json().catch(() => null);
    if (!res?.ok) return toast(j?.error ?? '되살리지 못했어요.', 'error');
    toast(`${j.bean} — 레시피 ${j.recipes} · 발주 ${j.purchases} · 평가 ${j.feedback}건을 되살렸어요.`);
    loadDetail(picked);
  };

  const beans = detail ? (onlyMissing ? detail.beans.filter((b) => missingOf(b) > 0) : detail.beans) : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, marginTop: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <p className="text-title font-medium text-foreground" style={{ margin: 0 }}>필터커피 백업 · 복구</p>
          <p className="text-body text-muted-foreground" style={{ margin: '2px 0 0' }}>
            매주 일요일 밤 레시피 · 발주 · 추출 평가 전체를 백업하고, 아카이브에서 기록을 지우기 직전에도 사본을 남겨요. 되살리기는 지금 비어 있는 것만 채워요.
          </p>
        </div>
        <button className="ta-btn" style={{ height: 40 }} disabled={busy === 'backup'} onClick={backupNow}>
          {busy === 'backup' ? '백업 중…' : '지금 백업'}
        </button>
      </div>

      <div className="grid gap-8 md:grid-cols-[260px_minmax(0,1fr)]">
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <p className="ta-label" style={{ margin: '0 0 8px' }}>백업</p>
          {list == null && <p className="text-body text-muted-foreground">불러오는 중…</p>}
          {list?.length === 0 && <p className="text-body text-muted-foreground">아직 백업이 없어요. 첫 주간 백업은 이번 일요일 밤이에요.</p>}
          {list?.map((e) => (
            <button
              key={e.path}
              onClick={() => setPicked(e.path)}
              className={`text-left text-body ${picked === e.path ? 'text-foreground font-medium' : 'text-muted-foreground'}`}
              style={{ background: 'none', border: 0, borderTop: '1px solid hsl(var(--border))', padding: '10px 0', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', gap: 8 }}
            >
              <span className="tabular">{when(e.takenAt)}</span>
              <span className="text-caption">{KIND_LABEL[e.kind]}</span>
            </button>
          ))}
        </div>

        <div className="min-w-0">
          {!picked && <p className="text-body text-muted-foreground">왼쪽에서 백업을 고르세요.</p>}
          {picked && !detail && <p className="text-body text-muted-foreground">불러오는 중…</p>}
          {detail && (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 8 }}>
                <p className="ta-label" style={{ margin: 0 }}>
                  {when(detail.takenAt)} {KIND_LABEL[detail.kind]} 백업{detail.note ? ` — ${detail.note}` : ''}
                </p>
                <label className="text-caption text-muted-foreground" style={{ display: 'inline-flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
                  <input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} />
                  되살릴 것만
                </label>
              </div>
              {beans.length === 0 && (
                <p className="text-body text-muted-foreground">{onlyMissing ? '이 백업에서 되살릴 기록이 없어요 — 지금 데이터에 모두 있어요.' : '원두가 없어요.'}</p>
              )}
              {beans.map((b) => {
                const n = missingOf(b);
                return (
                  <div key={b.beanKey} style={{ display: 'flex', alignItems: 'center', gap: 12, borderTop: '1px solid hsl(var(--border))', padding: '10px 0' }}>
                    <span className="text-body text-foreground" style={{ flex: 1, minWidth: 0, wordBreak: 'keep-all' }}>{b.bean}</span>
                    <span className="text-caption text-muted-foreground" style={{ whiteSpace: 'nowrap' }}>
                      {n > 0 ? `없음: ${missingText(b)}` : `레시피 ${b.recipes} · 지금도 있음`}
                    </span>
                    <button className="ta-btn" style={{ height: 36, flexShrink: 0 }} disabled={n === 0 || busy != null} onClick={() => restore(b)}>
                      {busy === b.beanKey ? '되살리는 중…' : '되살리기'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
