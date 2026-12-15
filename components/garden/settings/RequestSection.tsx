'use client';

import { useEffect, useState } from 'react';
import { STORES, type StoreId } from '@/lib/types';
import SettingsSection from './SettingsSection';

// 요청 보내기 — 분쇄도 측정 · 원두카드 제작. 그 항목 담당자에게 이메일 · 앱 푸시(담당자가 없으면 원두 알림 수신자 전체).
// 2026-12-15 v2 정리: 값 고르기는 알약(D4), 입력마다 작은 라벨 + 밑줄(§2), 결과는 파스텔 상태(D5). 이 화면의 검은 버튼은 「보내기」 하나.

const PRESETS = [
  { id: 'slope', label: '분쇄도 측정 — 다이얼 6 · 8 · 10 × 각 3샷' },
  { id: 'custom', label: '직접 입력' },
];
type RequestKind = 'grind' | 'beancard';
const KINDS: { id: RequestKind; label: string }[] = [
  { id: 'grind', label: '분쇄도 측정' },
  { id: 'beancard', label: '원두카드 제작' },
];

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div>
    <p className="text-caption text-muted-foreground">{label}</p>
    <div className="mt-1">{children}</div>
  </div>
);

export default function RequestSection() {
  const [kind, setKind] = useState<RequestKind>('grind');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [note, setNote] = useState('');
  const [stores, setStores] = useState<StoreId[]>(['pangyo']);
  const [preset, setPreset] = useState('slope');
  const [customDetail, setCustomDetail] = useState('');
  const [staff, setStaff] = useState<string[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [bean, setBean] = useState('');

  useEffect(() => {
    fetch('/api/garden-grind-request', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { emails: [] }))
      .then((d) => setStaff(Array.isArray(d.emails) ? d.emails : []));
  }, []);

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const detail = preset === 'custom' ? customDetail.trim() : (PRESETS.find((p) => p.id === preset)?.label ?? '');
  const canSend = !sending && (kind === 'grind' ? stores.length > 0 && detail !== '' : bean.trim() !== '');

  const send = async () => {
    if (!canSend) return;
    setSending(true);
    setResult(null);
    try {
      const [url, body] =
        kind === 'grind'
          ? ['/api/garden-grind-request', { stores, detail, note: note.trim() || undefined, emails: picked.length > 0 ? picked : undefined }]
          : ['/api/garden-beancard-request', { bean: bean.trim(), note: note.trim() || undefined }];
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? '발송에 실패했어요.');
      const names = (j.sentTo as string[]).map((e) => e.split('@')[0]).join(', ');
      setResult({ ok: true, text: `${names}에게 이메일 · 푸시로 보냈습니다.` });
      setNote('');
      if (kind === 'beancard') setBean('');
    } catch (e) {
      setResult({ ok: false, text: (e as Error).message });
    } finally {
      setSending(false);
    }
  };

  const pill = (on: boolean) => `ta-seg-item ${on ? 'ta-seg-on' : ''}`;

  return (
    <SettingsSection id="request" title="요청 보내기" desc="그 항목 담당자에게 이메일 · 앱 푸시로 갑니다.">
      <div className="ta-seg" role="tablist" aria-label="요청 종류">
        {KINDS.map((k) => (
          <button key={k.id} type="button" role="tab" aria-selected={kind === k.id} className={pill(kind === k.id)} onClick={() => (setKind(k.id), setResult(null))}>
            {k.label}
          </button>
        ))}
      </div>

      <div className="mt-6 max-w-xl space-y-6">
        {kind === 'grind' ? (
          <>
            <Field label="지점">
              <div className="ta-seg">
                {STORES.map((s) => (
                  <button key={s.id} type="button" aria-pressed={stores.includes(s.id)} className={pill(stores.includes(s.id))} onClick={() => setStores((p) => toggle(p, s.id))}>
                    {s.label}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="내용">
              <div className="ta-seg">
                {PRESETS.map((p) => (
                  <button key={p.id} type="button" aria-pressed={preset === p.id} className={pill(preset === p.id)} onClick={() => setPreset(p.id)}>
                    {p.label}
                  </button>
                ))}
              </div>
              {preset === 'custom' && (
                <input type="text" value={customDetail} onChange={(e) => setCustomDetail(e.target.value)} placeholder="예: 다이얼 7.0 3샷 측정" className="ta-input mt-2 w-full" />
              )}
            </Field>
          </>
        ) : (
          <Field label="원두명">
            <input type="text" value={bean} onChange={(e) => setBean(e.target.value)} placeholder="예: 페루 게이샤" className="ta-input w-full" />
          </Field>
        )}

        <Field label="메모 (선택)">
          <input type="text" value={note} onChange={(e) => setNote(e.target.value)} placeholder="예: 이번 주 안에 부탁해요" className="ta-input w-full" />
        </Field>

        {kind === 'grind' && staff.length > 0 && (
          <Field label="받는 사람 (안 고르면 전체)">
            <div className="ta-seg">
              {staff.map((email) => (
                <button key={email} type="button" aria-pressed={picked.includes(email)} className={pill(picked.includes(email))} onClick={() => setPicked((p) => toggle(p, email))}>
                  {email.split('@')[0]}
                </button>
              ))}
            </div>
          </Field>
        )}

        <div className="flex flex-wrap items-center gap-4">
          <button type="button" onClick={send} disabled={!canSend} className="ta-btn-primary">
            {sending ? '보내는 중…' : '요청 보내기'}
          </button>
          {result && <p className={`text-body ${result.ok ? 'ta-tone-ok' : 'ta-tone-bad'}`}>{result.text}</p>}
        </div>
      </div>
    </SettingsSection>
  );
}
