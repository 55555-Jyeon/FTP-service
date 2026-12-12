import type { Folder } from '../types';

/** 조작이 없거나 갱신이 끊긴 채 이 시간이 지나면 수정 권한이 풀린다. firestore.rules와 맞춘다 */
export const LOCK_TTL_MS = 2 * 60 * 1000;
export const MAX_MEMBERS = 10;

/** 수정 권한. at은 마지막으로 갱신한 서버 시각(ms) */
export interface LockType {
  uid: string;
  /** 탭마다 다른 값. 같은 사람의 다른 기기를 구분한다 */
  session: string;
  name: string;
  at: number;
}

export interface SharedDocType {
  id: string;
  /** 여행 JSON */
  data: string;
  ownerUid: string;
  members: string[];
  names: Record<string, string>;
  lock: LockType | null;
}

/** 다른 사람(또는 내 다른 기기)이 지금 수정 중이면 그 잠금, 아니면 null */
export function activeLock(lock: LockType | null, session: string, now: number): LockType | null {
  if (!lock || lock.session === session) return null;
  return now - lock.at < LOCK_TTL_MS ? lock : null;
}

/**
 * 받아 온 공유 여행. 이동 시간·도로 경로는 저장하지 않으므로,
 * 일정이 그대로면 이 브라우저에서 받아 둔 값을 이어 쓴다.
 */
export function fromShared(id: string, json: string, local: Folder | undefined): Folder | null {
  let folder: Folder;
  try {
    folder = { ...(JSON.parse(json) as Folder), id };
  } catch {
    return null;
  }
  const before = local?.itinerary;
  if (!folder.itinerary || !before || before.createdAt !== folder.itinerary.createdAt) return folder;
  const { travel, routePaths } = before;
  return {
    ...folder,
    itinerary: { ...folder.itinerary, ...(travel ? { travel } : {}), ...(routePaths ? { routePaths } : {}) },
  };
}
