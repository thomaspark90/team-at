'use client';

import { useEffect, useState } from 'react';
import { PENDING_CHANGED_EVENT, fetchPending } from '@/lib/schedule/pending-client';
import type { PeoplePending } from '@/lib/schedule/people';

/** 처리할 신청 수. undefined = 확인 전, null = 확인하지 못함. enabled 가 false 면 부르지 않는다. */
export function usePending(enabled = true): PeoplePending | null | undefined {
  const [pending, setPending] = useState<PeoplePending | null | undefined>(undefined);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const refresh = () => fetchPending().then((p) => alive && setPending(p));
    refresh();
    window.addEventListener(PENDING_CHANGED_EVENT, refresh);
    return () => {
      alive = false;
      window.removeEventListener(PENDING_CHANGED_EVENT, refresh);
    };
  }, [enabled]);
  return pending;
}
