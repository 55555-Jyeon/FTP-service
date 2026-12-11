import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CloudType, UserType } from '../lib/cloud';
import { serialize, type SnapshotType } from '../lib/sync';
import type { Folder } from '../types';
import { useAccountStore } from './useAccountStore';
import { usePlaceStore } from './usePlaceStore';

const trip = (id: string): Folder => ({ id, name: id, country: '일본', places: [], itinerary: null });
const me: UserType = { uid: 'me', email: 'me@example.com' };
const initial = useAccountStore.getState();
const ids = () => usePlaceStore.getState().folders.map((f) => f.id);

/** 메모리에 저장하는 가짜 계정 서비스 */
function fakeCloud() {
  const saved: SnapshotType = {};
  let onUser: (user: UserType | null) => void = () => {};
  let onTrips: ((trips: SnapshotType) => void) | null = null;
  const cloud: CloudType = {
    onUser: (listener) => {
      onUser = listener;
      return () => {};
    },
    signIn: vi.fn(async () => onUser(me)),
    signOut: vi.fn(async () => onUser(null)),
    watchTrips: (_uid, listener) => {
      onTrips = listener;
      listener({ ...saved });
      return () => {
        onTrips = null;
      };
    },
    writeTrip: vi.fn(async (_uid, id, json) => {
      saved[id] = json;
    }),
    deleteTrip: vi.fn(async (_uid, id) => {
      delete saved[id];
    }),
    reauthenticate: vi.fn(async () => {}),
    deleteAllTrips: vi.fn(async () => {
      Object.keys(saved).forEach((id) => delete saved[id]);
    }),
    deleteUser: vi.fn(async () => onUser(null)),
  };
  return { cloud, saved, push: () => onTrips?.({ ...saved }), setUser: (u: UserType | null) => onUser(u) };
}

let fake: ReturnType<typeof fakeCloud>;
const settle = () => vi.advanceTimersByTimeAsync(2000);

beforeEach(async () => {
  vi.useFakeTimers();
  const memory = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => memory.get(k) ?? null,
    setItem: (k: string, v: string) => void memory.set(k, v),
    removeItem: (k: string) => void memory.delete(k),
  });
  usePlaceStore.setState({ folders: [] });
  useAccountStore.setState(initial, true);
  fake = fakeCloud();
  await useAccountStore.getState().init(async () => fake.cloud);
});
afterEach(() => {
  fake.setUser(null);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('useAccountStore', () => {
  it('브라우저에 여행이 있으면 로그인할 때 옮길지 묻고, 옮기면 계정에 올린다', async () => {
    usePlaceStore.setState({ folders: [trip('guest')] });
    await useAccountStore.getState().signIn();
    expect(useAccountStore.getState().pendingCount).toBe(1);
    expect(fake.saved).toEqual({});

    useAccountStore.getState().answerMigrate(true);
    await settle();
    expect(Object.keys(fake.saved)).toEqual(['guest']);
  });

  it('옮기지 않으면 따로 두었다가 로그아웃하면 다시 보여 준다', async () => {
    usePlaceStore.setState({ folders: [trip('guest')] });
    fake.saved.cloud = serialize(trip('cloud'));
    await useAccountStore.getState().signIn();
    useAccountStore.getState().answerMigrate(false);
    expect(ids()).toEqual(['cloud']);

    await useAccountStore.getState().signOut();
    expect(ids()).toEqual(['guest']);
    expect(Object.keys(fake.saved)).toEqual(['cloud']);
  });

  it('로그인한 동안 바꾼 것은 계정에 저장하고, 로그아웃하면 브라우저에서 지운다', async () => {
    await useAccountStore.getState().signIn();
    usePlaceStore.setState({ folders: [trip('new')] });
    await settle();
    expect(fake.saved.new).toBe(serialize(trip('new')));
    expect(useAccountStore.getState().saving).toBe('saved');

    await useAccountStore.getState().signOut();
    expect(ids()).toEqual([]);
    expect(fake.saved.new).toBeDefined();
  });

  it('다른 기기의 변경을 받아 오고, 지운 여행은 계정에서도 지운다', async () => {
    await useAccountStore.getState().signIn();
    fake.saved.other = serialize(trip('other'));
    fake.push();
    expect(ids()).toEqual(['other']);

    usePlaceStore.getState().removeFolder('other');
    await settle();
    expect(fake.saved).toEqual({});
  });

  it('저장하지 못한 변경이 있으면 로그아웃하지 않는다', async () => {
    await useAccountStore.getState().signIn();
    vi.mocked(fake.cloud.writeTrip).mockRejectedValue(new Error('offline'));
    usePlaceStore.setState({ folders: [trip('new')] });

    await useAccountStore.getState().signOut();
    expect(fake.cloud.signOut).not.toHaveBeenCalled();
    expect(ids()).toEqual(['new']);
    expect(useAccountStore.getState().message).toContain('로그아웃하지 못했어요');
  });

  it('계정을 삭제하면 저장한 여행과 브라우저의 사본을 지운다', async () => {
    await useAccountStore.getState().signIn();
    usePlaceStore.setState({ folders: [trip('new')] });
    await settle();

    await useAccountStore.getState().deleteAccount();
    expect(fake.cloud.reauthenticate).toHaveBeenCalled();
    expect(fake.saved).toEqual({});
    expect(ids()).toEqual([]);
    expect(useAccountStore.getState().status).toBe('signed-out');
  });

  it('계정 삭제가 중간에 실패하면 여행을 잃지 않고 다시 저장한다', async () => {
    await useAccountStore.getState().signIn();
    usePlaceStore.setState({ folders: [trip('a'), trip('b')] });
    await settle();
    vi.mocked(fake.cloud.deleteAllTrips).mockImplementation(async () => {
      delete fake.saved.a;
      throw new Error('offline');
    });

    await useAccountStore.getState().deleteAccount();
    await settle();
    expect(ids()).toEqual(['a', 'b']);
    expect(Object.keys(fake.saved).sort()).toEqual(['a', 'b']);
    expect(useAccountStore.getState().status).toBe('signed-in');
  });

  it('서버의 목록을 받기 전에는 저장됨으로 보이지 않는다', async () => {
    fake.cloud.watchTrips = () => () => {};
    await useAccountStore.getState().signIn();
    expect(useAccountStore.getState().saving).toBe('saving');
  });
});
