'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { GardenTopicMap, GardenTopicId } from '@/lib/garden-notify-topics';
import { EMPTY_TOPICS, topicsOfScope } from '@/lib/garden-notify-topics';
import { type RecipientRow } from '@/components/NotifyRecipients';
import NotifySettings from '@/components/NotifySettings';
import EmailAddPicker, { useTeamEmails } from '@/components/EmailAddPicker';
import NametagContacts from '@/components/garden/nametags/NametagContacts';
import { groupByNav } from '@/lib/garden/notify-topic-groups';
import SettingsSection from './SettingsSection';

// 알림 — 내 수신 채널 + 외부 이메일 담당자(2026-11-26 직원 명부 통합 이후 계정 담당자는 「업무 지정」에서).
// 재무 쪽 수신자(송금 · 재고)는 저장 위치가 달라 별도 API 지만, 화면에선 같은 「누가 이 알림을 받나」 목록에 함께 둔다.
// 2026-12-15 디자인 시스템 v2 정리: 인라인 스타일 → 토큰, 칩은 회색 알약, 긴 안내는 한 줄로.

type FinanceTopic = 'transfer' | 'stock';
// tab = 속한 가든 탭 key. 송금 요청은 가든 메뉴에 없어 맨 끝 '회계' 묶음으로 간다.
const FINANCE_TOPICS: { id: FinanceTopic; label: string; desc: string; tab?: string }[] = [
  { id: 'transfer', label: '송금 요청', desc: '새 송금 요청이 등록되면 알림' },
  { id: 'stock', label: '원두 재고', desc: '재고 20%·소진 시 알림', tab: 'pricing' },
];

interface TopicRow {
  k: string;
  label: string;
  desc: string;
  emails: string[];
  onAdd: (email: string) => void;
  onRemove: (email: string) => void;
}

export default function NotificationSection({ recipients }: { recipients: RecipientRow[] | null }) {
  const [map, setMap] = useState<GardenTopicMap>(EMPTY_TOPICS);
  const [rows, setRows] = useState<RecipientRow[]>(recipients ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 로그인 계정이 있는 이메일은 직원 명부에서 켜고 끈다 — 여기서는 숨기되 저장할 때는 그대로 둔다.
  // 팀 계정 목록을 못 읽으면(빈 목록) 구분할 수 없으므로 전부 보여 준다.
  const teamEmails = useTeamEmails();
  const internal = new Set(teamEmails.map((e) => e.toLowerCase()));
  const isExternal = (email: string) => !internal.has(email.toLowerCase());

  useEffect(() => {
    fetch('/api/garden-notify-topics', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : EMPTY_TOPICS))
      .then((d) => setMap({ ...EMPTY_TOPICS, ...d }));
  }, []);
  useEffect(() => {
    if (recipients) setRows(recipients);
  }, [recipients]);

  const saveGarden = async (topic: GardenTopicId, emails: string[]) => {
    setBusy(true);
    setError(null);
    const res = await fetch('/api/garden-notify-topics', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topic, emails }) });
    if (res.ok) setMap({ ...EMPTY_TOPICS, ...(await res.json()) });
    else setError((await res.json().catch(() => null))?.error ?? '저장에 실패했어요.');
    setBusy(false);
  };

  // 재무 수신자는 사람 한 명이 여러 항목을 가지므로 항목을 켜고 끄는 방식으로 저장한다. 둘 다 꺼지면 목록에서 뺀다.
  const saveFinance = async (email: string, topic: FinanceTopic, on: boolean) => {
    setBusy(true);
    setError(null);
    const cur = rows.find((r) => r.email === email);
    const next = { transfer: cur?.transfer ?? false, stock: cur?.stock ?? false, [topic]: on };
    try {
      const res = await fetch('/api/notify/recipients', {
        method: !next.transfer && !next.stock ? 'DELETE' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(!next.transfer && !next.stock ? { email } : { email, ...next }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || '저장에 실패했어요.');
      setRows(j.recipients as RecipientRow[]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // 가든 항목 + (관리자만) 재무 항목을 한 목록으로 만든 뒤 내비 순서로 묶는다. 스탭밀 항목은 /studio/settings.
  const groups = groupByNav<TopicRow & { tab?: string }>(
    [
      ...topicsOfScope('garden').map((t) => ({
        tab: t.tab,
        label: t.label,
        desc: t.desc,
        emails: map[t.id],
        k: t.id as string,
        onAdd: (email: string) => saveGarden(t.id, Array.from(new Set([...map[t.id], email]))),
        onRemove: (email: string) => saveGarden(t.id, map[t.id].filter((e) => e !== email)),
      })),
      ...(recipients ? FINANCE_TOPICS : []).map((t) => ({
        tab: t.tab,
        label: t.label,
        desc: t.desc,
        emails: rows.filter((r) => r[t.id]).map((r) => r.email),
        k: t.id as string,
        onAdd: (email: string) => saveFinance(email, t.id, true),
        onRemove: (email: string) => saveFinance(email, t.id, false),
      })),
    ],
    '회계',
  );

  const topic = (it: TopicRow) => {
    const inside = it.emails.filter((e) => !isExternal(e)).length;
    return (
      <div key={it.k} className="py-3">
        <p className="text-body">{it.label}</p>
        <p className="text-caption text-muted-foreground">
          {it.desc}
          {inside > 0 && ` · 계정 담당자 ${inside}명`}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {it.emails.filter(isExternal).map((email) => (
            <span key={email} className="inline-flex h-8 items-center gap-1 rounded-full bg-muted/50 pl-3 pr-1 text-caption">
              {email.split('@')[0]}
              <button
                type="button"
                onClick={() => it.onRemove(email)}
                disabled={busy}
                aria-label={`${email} 빼기`}
                className="flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
              >
                ×
              </button>
            </span>
          ))}
          <EmailAddPicker candidates={[]} exclude={it.emails} onAdd={it.onAdd} busy={busy} onError={setError} />
        </div>
      </div>
    );
  };

  return (
    <SettingsSection
      id="notify"
      title="알림"
      desc={
        <>
          누가 받을지는{' '}
          <Link href="/garden/schedule/staff?g=duty" className="text-foreground underline underline-offset-2">
            직원 명부 › 업무 지정
          </Link>
          에서 고릅니다. 여기서는 내 수신 채널과 계정이 없는 외부 이메일만 다룹니다.
        </>
      }
    >
      <p className="ta-label">내 수신 채널</p>
      <div className="max-w-xl">
        <NotifySettings bare />
      </div>

      <p className="ta-label mt-12">외부 이메일 담당자</p>
      <div className="space-y-8">
        {/* 내비 메뉴 순서대로 — 왼쪽 메뉴 이름, 오른쪽 그 메뉴의 알림(모바일은 위아래) */}
        {groups.map((g) => (
          <div key={g.key} className="grid gap-x-8 md:grid-cols-[8rem_minmax(0,1fr)]">
            <p className="py-3 text-body font-medium">{g.label}</p>
            <div className="min-w-0">
              {g.items.map(topic)}
              {g.key === 'nametags' && <NametagContacts assignees={map.nametagPrint} />}
            </div>
          </div>
        ))}
      </div>
      {error && <p className="ta-error mt-4 text-body">{error}</p>}
      <p className="ta-prose mt-8 text-caption text-muted-foreground">
        담당자를 정하지 않으면 요청 · 이슈 리뷰 · 측정 업로드 알림은 원두 알림 수신자 전체에게 갑니다. 레시피 등록 · 수정 알림은 담당자를 정했을 때만 갑니다.
      </p>
    </SettingsSection>
  );
}
