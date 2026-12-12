import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ShareCloudType } from '../lib/cloud';
import { activeLock, fromShared, LOCK_TTL_MS, type SharedDocType } from '../lib/share';
import { serialize } from '../lib/sync';
import type { Folder } from '../types';
import { usePlaceStore } from './usePlaceStore';
import { SESSION, useShareStore } from './useShareStore';

const trip = (id: string, name = id): Folder => ({ id, name, country: '일본', places: [], itinerary: null });
const me = { uid: 'me', email: 'me@example.com', name: '나' };
const initial = useShareStore.getState();
const nameOf = (id: string) => usePlaceStore.getState().folders.find((f) => f.id === id)?.name;
const doc = (patch: Partial<SharedDocType> = {}): SharedDocType => ({
  id: 's1',
  data: serialize(trip('s1', '도쿄')),
  ownerUid: 'friend',
  members: ['friend', 'me'],
  names: { friend: '친구', me: '나' },
  lock: null,
  ...patch,
});

function fakeShare() {
  let listener: (docs: SharedDocType[]) => void = () => {};
  const cloud: ShareCloudType = {
    watch: (_uid, next) => {
      listener = next;
      return () => {};
    },
    create: vi.fn(async () => {}),
    join: vi.fn(async () => {}),
    leave: vi.fn(async () => {}),
    remove: vi.fn(async () => {}),
    acquire: vi.fn(async () => serialize(trip('s1', '도쿄'))),
    write: vi.fn(async () => {}),
    release: vi.fn(async () => {}),
  };
  return { cloud, emit: (...docs: SharedDocType[]) => listener(docs) };
}

let fake: ReturnType<typeof fakeShare>;
const store = () => useShareStore.getState();
const rename = (name: string) => usePlaceStore.getState().renameFolder('s1', name, '일본');

beforeEach(() => {
  vi.useFakeTimers();
  usePlaceStore.setState({ folders: [trip('own')], sharedIds: [], readOnlyIds: [] });
  useShareStore.setState(initial, true);
  fake = fakeShare();
  store().connect(fake.cloud, me);
  fake.emit(doc());
});
afterEach(() => {
  store().disconnect();
  vi.useRealTimers();
});

describe('useShareStore', () => {
  it('함께 짜는 여행은 수정을 시작하기 전에는 바꿀 수 없다', () => {
    rename('바꿈');
    usePlaceStore.getState().removeFolder('s1');
    expect(nameOf('s1')).toBe('도쿄');
  });

  it('수정 중의 변경을 저장하고, 마치면 남은 변경과 함께 권한을 놓는다', async () => {
    await store().begin('s1');
    rename('첫 번째');
    await vi.advanceTimersByTimeAsync(1000);
    expect(fake.cloud.write).toHaveBeenLastCalledWith(
      's1',
      expect.objectContaining({ uid: 'me', session: SESSION }),
      expect.stringContaining('첫 번째'),
    );

    rename('두 번째');
    await store().release();
    expect(fake.cloud.release).toHaveBeenCalledWith('s1', expect.stringContaining('두 번째'));
    rename('세 번째');
    expect(nameOf('s1')).toBe('두 번째');
  });

  it('다른 사람의 변경은 바로 보인다', () => {
    fake.emit(doc({ data: serialize(trip('s1', '오사카')) }));
    expect(nameOf('s1')).toBe('오사카');
  });

  it('다른 사람이 수정 중이면 시작하지 못하고 누구인지 알려 준다', async () => {
    fake.emit(doc({ lock: { uid: 'friend', session: 'x', name: '친구', at: Date.now() } }));
    vi.mocked(fake.cloud.acquire).mockRejectedValue(new Error('permission-denied'));
    await store().begin('s1');
    expect(store().editingId).toBeNull();
    expect(store().message).toBe('친구님이 수정 중이에요.');
  });

  it('권한이 넘어가면 보기로 바꾸고 계정의 내용을 보여 준다', async () => {
    await store().begin('s1');
    rename('내 수정');
    fake.emit(
      doc({ data: serialize(trip('s1', '친구 수정')), lock: { uid: 'friend', session: 'x', name: '친구', at: Date.now() } }),
    );
    expect(store().editingId).toBeNull();
    expect(nameOf('s1')).toBe('친구 수정');
    await vi.advanceTimersByTimeAsync(1000);
    expect(fake.cloud.write).not.toHaveBeenCalled();
  });

  it('조작이 없으면 2분 뒤에 권한을 놓는다', async () => {
    await store().begin('s1');
    await vi.advanceTimersByTimeAsync(LOCK_TTL_MS + 1000);
    expect(store().editingId).toBeNull();
    expect(fake.cloud.release).toHaveBeenCalled();
  });

  it('공유를 시작하면 여행이 새 id로 옮겨 가고 브라우저 저장에서 빠진다', async () => {
    const id = await store().share('own');
    const state = usePlaceStore.getState();
    expect(id).not.toBeNull();
    expect(state.folders.map((f) => f.id)).not.toContain('own');
    expect(state.sharedIds).toContain(id);
    expect(state.readOnlyIds).toContain(id);
  });

  it('공유를 그만하면 내 여행으로 남는다', async () => {
    fake.emit(doc({ ownerUid: 'me' }));
    await store().stopSharing('s1');
    expect(fake.cloud.remove).toHaveBeenCalledWith('s1');
    expect(usePlaceStore.getState().sharedIds).toEqual([]);
    rename('내 것');
    expect(nameOf('s1')).toBe('내 것');
  });

  it('삭제 직후 목록이 먼저 와도 내 여행은 사라지지 않는다', async () => {
    fake.emit(doc({ ownerUid: 'me' }));
    vi.mocked(fake.cloud.remove).mockImplementation(async () => fake.emit());
    await store().stopSharing('s1');
    expect(nameOf('s1')).toBe('도쿄');
    expect(usePlaceStore.getState().sharedIds).toEqual([]);
    expect(store().message).toBeNull();
  });

  it('참여한 사람이 나가면 내 목록에서만 사라진다', async () => {
    await store().remove('s1');
    expect(fake.cloud.leave).toHaveBeenCalledWith('s1', 'me');
    expect(fake.cloud.remove).not.toHaveBeenCalled();
    expect(nameOf('s1')).toBeUndefined();
  });

  it('로그아웃하면 함께 짜는 여행은 지우고 내 여행은 남긴다', () => {
    store().disconnect();
    expect(usePlaceStore.getState().folders.map((f) => f.id)).toEqual(['own']);
  });
});

describe('share', () => {
  it('2분 동안 갱신이 없는 잠금과 내 탭의 잠금은 막지 않는다', () => {
    const lock = { uid: 'friend', session: 'x', name: '친구', at: 1000 };
    expect(activeLock(lock, 'mine', 2000)).toBe(lock);
    expect(activeLock(lock, 'mine', 1000 + LOCK_TTL_MS)).toBeNull();
    expect(activeLock(lock, 'x', 2000)).toBeNull();
  });

  it('일정이 그대로면 받아 둔 이동 시간을 이어 쓴다', () => {
    const itinerary = { dayCount: 1, days: [], source: 'local' as const, createdAt: 1 };
    const local: Folder = { ...trip('a'), itinerary: { ...itinerary, travel: { walking: [null] } } };
    const json = serialize(local);
    expect(fromShared('a', json, local)?.itinerary?.travel).toEqual({ walking: [null] });
    expect(fromShared('a', json, undefined)?.itinerary?.travel).toBeUndefined();
  });
});
