import { get, list, put } from '@vercel/blob';
import { brewFeedbackRecords, dripRecipeRecords, purchaseRecords } from '@/lib/blob-records';
import type { GardenSnapshot, SnapshotKind } from '@/lib/garden/snapshot-restore';

// 필터커피 타임머신 저장소 (2026-12-10 대표 지시) — 레시피 · 발주 · 추출 평가 전체를 통째로 한 파일에 남긴다.
// - weekly: 매주 일요일 밤(크론 /api/cron/garden-snapshot) · manual: 복구 화면의 [지금 백업]
// - before-delete: 아카이브 [기록 삭제] 직전에 그 원두 레시피만 — 주간 백업 사이에 만든 레시피도 되살릴 수 있게
// 스냅샷은 지우지 않고 계속 쌓는다(원두 데이터가 작아 한 주 1파일이면 부담이 없다).

export const SNAPSHOT_PREFIX = 'backups/garden/';

const save = async (path: string, snap: GardenSnapshot) => {
  await put(path, JSON.stringify(snap), { access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true });
  return path;
};

const stamp = (iso: string) => iso.replace(/[:.]/g, '-');

/** 전체 스냅샷 — 주간·수동 */
export async function takeSnapshot(kind: Exclude<SnapshotKind, 'before-delete'>): Promise<string> {
  const [recipes, purchases, feedback] = await Promise.all([
    dripRecipeRecords.readAll(),
    purchaseRecords.readAll(),
    brewFeedbackRecords.readAll(),
  ]);
  const takenAt = new Date().toISOString();
  return save(`${SNAPSHOT_PREFIX}${kind}/${stamp(takenAt)}.json`, { takenAt, kind, recipes, purchases, feedback });
}

/** 삭제 직전 사본 — 지울 레시피만 */
export async function snapshotBeforeDelete(recipes: GardenSnapshot['recipes'], bean: string): Promise<string> {
  const takenAt = new Date().toISOString();
  return save(`${SNAPSHOT_PREFIX}before-delete/${stamp(takenAt)}.json`, { takenAt, kind: 'before-delete', note: bean, recipes, purchases: [], feedback: [] });
}

export interface SnapshotEntry {
  path: string;
  kind: SnapshotKind;
  takenAt: string; // 업로드 시각
  size: number;
}

export async function listSnapshots(): Promise<SnapshotEntry[]> {
  const out: SnapshotEntry[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: SNAPSHOT_PREFIX, cursor });
    for (const b of page.blobs) {
      const kind = b.pathname.slice(SNAPSHOT_PREFIX.length).split('/')[0] as SnapshotKind;
      if (kind !== 'weekly' && kind !== 'manual' && kind !== 'before-delete') continue;
      out.push({ path: b.pathname, kind, takenAt: new Date(b.uploadedAt).toISOString(), size: b.size });
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return out.sort((a, b) => b.takenAt.localeCompare(a.takenAt));
}

export const isSnapshotPath = (p: unknown): p is string =>
  typeof p === 'string' && p.startsWith(SNAPSHOT_PREFIX) && p.endsWith('.json') && !p.includes('..');

export async function readSnapshot(path: string): Promise<GardenSnapshot | null> {
  const res = await get(path, { access: 'private', useCache: false });
  if (!res) return null;
  try {
    return JSON.parse(await new Response(res.stream).text()) as GardenSnapshot;
  } catch {
    return null;
  }
}
