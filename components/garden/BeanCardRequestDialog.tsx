'use client';

import { useState } from 'react';
import type { PurchaseRecord } from '@/lib/types';
import { toast } from '@/components/Toast';

// 원두카드 요청 창 — 발주 리스트의 [카드]가 연다 (2026-12-11 대표 지시).
// 카드는 디자이너가 일러스트로 직접 만들어 인쇄해 주므로, [카드]는 자동 카드 화면을 여는 대신
// 디자이너에게 갈 정보(한글·영문 원두명 · 로스팅사 · 테이스팅 노트)를 보여 주고 요청 메일을 보낸다.
// 메일·권한·기록은 수령 창의 [원두카드 요청하기]와 같은 API(/api/purchases/card-request)를 쓴다.
// 영문명이 아직 확정 전이면 요청할 수 없으니 수령 창으로 넘긴다(onNeedReceive).

/** 요청 완료 문구 — 수령 창(BeanReceiveDialog)과 같이 쓴다. 받은 담당자를 보여 줘 잘못 지정된 경우를 바로 알게 한다 */
export function cardRequestedToast(sentTo: string[]): string {
  const names = sentTo.map((e) => `${e.split('@')[0]}님`).join(', ');
  return names ? `원두카드 제작을 요청했어요 — ${names}에게 전달됐어요` : '원두카드 제작을 요청했어요';
}

export type CardRequestTarget = Pick<
  PurchaseRecord,
  'id' | 'bean' | 'beanEn' | 'beanEnConfirmed' | 'roastery' | 'tastingNotes' | 'cardRequested' | 'cardDone'
>;

export default function BeanCardRequestDialog({
  record,
  onClose,
  onSaved,
  onNeedReceive,
}: {
  record: CardRequestTarget;
  onClose: () => void;
  onSaved: (updated: PurchaseRecord) => void;
  /** 영문명 미확정 — 수령 창을 열어 먼저 확정하게 한다 */
  onNeedReceive: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirmed = !!record.beanEnConfirmed && !!record.beanEn?.trim();
  const requested = !!record.cardRequested && !record.cardRequested.note;

  const send = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/purchases/card-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: record.id }),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok) throw new Error(j?.error ?? '요청에 실패했습니다.');
      onSaved(j.record as PurchaseRecord);
      toast(cardRequestedToast((j.sentTo as string[] | undefined) ?? []));
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  };

  const box = (label: string, value: string | undefined) => {
    const v = value?.trim();
    return (
      <div className="rounded-md bg-muted/40" style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span className="text-caption text-muted-foreground">{label}</span>
        <span className={`text-body ${v ? 'font-medium text-foreground' : 'text-muted-foreground'}`} style={{ wordBreak: 'break-word' }}>
          {v || '미입력'}
        </span>
      </div>
    );
  };

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="원두카드 요청"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
    >
      <div
        className="ta-card bg-background max-h-[92vh] w-full overflow-y-auto rounded-t-2xl sm:max-w-[420px] sm:rounded-md"
        onClick={(e) => e.stopPropagation()}
        style={{ display: 'flex', flexDirection: 'column', gap: 20 }}
      >
        <div>
          <p className="ta-label" style={{ margin: 0 }}>원두카드 요청</p>
          <p className="text-body text-muted-foreground" style={{ margin: '4px 0 0' }}>
            {!confirmed
              ? '영문 원두명이 아직 확정되지 않았어요. 수령에서 봉투 표기로 확정한 뒤 요청할 수 있어요.'
              : record.cardDone
                ? '이미 인쇄가 끝난 원두예요. 다시 만들어야 하면 아래 버튼으로 요청하세요.'
                : requested
                  ? '이미 요청한 원두예요. 다시 보내려면 아래 버튼을 누르세요.'
                  : '아래 정보가 원두카드 담당자(디자이너)에게 메일로 전달돼요. 봉투와 한 번 더 대조해 주세요.'}
          </p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {box('한글 원두명', record.bean)}
          {box(confirmed ? '영문 원두명 (확정)' : '영문 원두명 (미확정)', confirmed ? record.beanEn : undefined)}
          {box('로스팅사', record.roastery)}
          {box('테이스팅 노트', record.tastingNotes)}
        </div>

        {error && (
          <p className="text-caption ta-error" style={{ margin: 0 }}>
            {error}
          </p>
        )}

        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={onClose} disabled={saving} className="ta-btn" style={{ flex: 1 }}>
            닫기
          </button>
          {confirmed ? (
            <button onClick={send} disabled={saving} className="ta-btn-primary" style={{ flex: 2 }}>
              {saving ? '보내는 중…' : requested || record.cardDone ? '원두카드 다시 요청하기' : '원두카드 요청하기'}
            </button>
          ) : (
            <button onClick={onNeedReceive} className="ta-btn-primary" style={{ flex: 2 }}>
              수령에서 영문명 확정하기
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
