import type { Folder } from '../types';

/** 여행 id → 저장 형태(JSON) */
export type SnapshotType = Record<string, string>;

/** 계정에 저장하는 형태. 이동 시간·도로 경로는 다시 받을 수 있고 크기가 커서 뺀다 */
export function serialize(folder: Folder): string {
  if (!folder.itinerary) return JSON.stringify(folder);
  const { travel: _travel, routePaths: _paths, ...itinerary } = folder.itinerary;
  return JSON.stringify({ ...folder, itinerary });
}

function parse(json: string): Folder | null {
  try {
    return JSON.parse(json) as Folder;
  } catch {
    return null;
  }
}

export interface Reconciled {
  folders: Folder[];
  /** 계정과 브라우저가 같다고 확인한 값. 다음 비교의 기준 */
  base: SnapshotType;
  writes: SnapshotType;
  deletes: string[];
}

/**
 * 브라우저(local), 계정(remote), 마지막으로 같았던 값(base)을 비교해 합친다.
 * 한쪽만 바뀌었으면 그쪽을 따르고, 둘 다 바뀌었으면 브라우저 쪽을 남긴다.
 */
export function reconcile(local: Folder[], remote: SnapshotType, base: SnapshotType): Reconciled {
  const result: Reconciled = { folders: [], base: {}, writes: {}, deletes: [] };
  const localIds = new Set(local.map((f) => f.id));

  const takeRemote = (id: string) => {
    const folder = parse(remote[id]);
    if (!folder) return;
    result.folders.push(folder);
    result.base[id] = remote[id];
  };

  for (const folder of local) {
    const { id } = folder;
    const mine = serialize(folder);
    const theirs = remote[id];
    if (theirs === mine) {
      result.folders.push(folder);
      result.base[id] = mine;
    } else if (theirs !== undefined && mine === base[id]) {
      takeRemote(id);
    } else if (theirs === undefined && mine === base[id]) {
      continue; // 다른 기기에서 지웠다
    } else {
      result.folders.push(folder);
      result.writes[id] = mine;
      if (theirs !== undefined) result.base[id] = theirs;
    }
  }

  for (const id of Object.keys(remote)) {
    if (localIds.has(id)) continue;
    if (remote[id] === base[id]) {
      result.deletes.push(id);
      result.base[id] = remote[id];
    } else takeRemote(id);
  }

  return result;
}
