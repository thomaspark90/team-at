import { NextResponse } from 'next/server';
import { SnapshotProblem } from './queries';

// 라우트 공통 응답 — 레시피 문제(환산값 없음 등)는 400, 그 밖은 500.
export const fail = (e: unknown) =>
  NextResponse.json({ error: (e as Error).message }, { status: e instanceof SnapshotProblem ? 400 : 500 });
export const ok = (body: Record<string, unknown> = {}) => NextResponse.json({ ok: true, ...body });
