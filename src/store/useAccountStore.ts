import { create } from 'zustand';
import { cloudConfigured, loadCloud, type CloudType, type UserType } from '../lib/cloud';
import { reconcile, serialize, type SnapshotType } from '../lib/sync';
import type { Folder } from '../types';
import { usePlaceStore } from './usePlaceStore';
import { useShareStore } from './useShareStore';

/** 이 브라우저가 어느 계정과 맞춰져 있는지 */
const SYNC_KEY = 'ftp-service:sync';
/** 계정으로 옮기지 않은 여행. 로그아웃하면 다시 보여 준다 */
const GUEST_KEY = 'ftp-service:guest';
const PUSH_DELAY_MS = 800;
const FLUSH_TIMEOUT_MS = 8000;

interface SyncMeta {
  uid: string;
  base: SnapshotType;
}

export type AccountStatusType = 'off' | 'loading' | 'signed-out' | 'signed-in';
export type SavingType = 'saving' | 'saved' | 'error';

interface AccountStore {
  status: AccountStatusType;
  user: UserType | null;
  saving: SavingType;
  /** 계정으로 옮길지 물어봐야 하는 여행 수. 묻는 중이 아니면 0 */
  pendingCount: number;
  /** 화면에 알릴 문제 */
  message: string | null;
  init: (load?: () => Promise<CloudType>) => Promise<void>;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  answerMigrate: (move: boolean) => void;
  deleteAccount: () => Promise<void>;
  dismissMessage: () => void;
}

let cloud: CloudType | null = null;
let base: SnapshotType = {};
/** 서버 목록을 한 번 받은 뒤에만 올린다 */
let ready = false;
let stopSync: (() => void) | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
/** 보냈고 아직 응답이 없는 값. 같은 값을 또 보내지 않는다 */
const sending = new Map<string, { json: string | null; done: Promise<void> }>();

const read = <T>(key: string): T | null => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null;
  } catch {
    return null;
  }
};
const saveMeta = (uid: string) => localStorage.setItem(SYNC_KEY, JSON.stringify({ uid, base } satisfies SyncMeta));
/** 계정에 내 것으로 저장하는 여행. 함께 짜는 여행은 useShareStore가 맡는다 */
const ownFolders = () => {
  const { folders, sharedIds } = usePlaceStore.getState();
  return folders.filter((f) => !sharedIds.includes(f.id));
};
const setFolders = (folders: Folder[]) => {
  const { folders: all, sharedIds } = usePlaceStore.getState();
  usePlaceStore.setState({
    folders: [...folders, ...all.filter((f) => sharedIds.includes(f.id))],
    lastRemoved: null,
  });
};

export const useAccountStore = create<AccountStore>()((set, get) => {
  /** 한 여행을 계정에 쓰거나(json) 지운다(null) */
  const send = (uid: string, id: string, json: string | null) => {
    if (!cloud || sending.get(id)?.json === json) return;
    set({ saving: 'saving' });
    const request = json === null ? cloud.deleteTrip(uid, id) : cloud.writeTrip(uid, id, json);
    const done = request.then(
      () => {
        if (sending.get(id)?.done !== done) return;
        sending.delete(id);
        if (json === null) delete base[id];
        else base[id] = json;
        saveMeta(uid);
        if (sending.size === 0) set({ saving: 'saved' });
      },
      (error: unknown) => {
        if (sending.get(id)?.done === done) sending.delete(id);
        set({ saving: 'error' });
        throw error;
      },
    );
    done.catch(() => undefined);
    sending.set(id, { json, done });
  };

  const push = (uid: string) => {
    clearTimeout(timer);
    if (!ready) return;
    const folders = ownFolders();
    const present = new Set(folders.map((f) => f.id));
    for (const folder of folders) {
      const json = serialize(folder);
      if (json !== base[folder.id]) send(uid, folder.id, json);
    }
    for (const id of Object.keys(base)) if (!present.has(id)) send(uid, id, null);
  };

  const stop = () => {
    clearTimeout(timer);
    stopSync?.();
    stopSync = null;
    ready = false;
    sending.clear();
  };

  const start = (uid: string) => {
    stop();
    if (!cloud) return;
    const meta = read<SyncMeta>(SYNC_KEY);
    base = meta?.uid === uid ? meta.base : {};
    saveMeta(uid);
    set({ saving: 'saving' }); // 서버의 목록을 받기 전

    const stopWatch = cloud.watchTrips(
      uid,
      (remote) => {
        const merged = reconcile(ownFolders(), remote, base);
        base = merged.base;
        ready = true;
        saveMeta(uid);
        setFolders(merged.folders);
        push(uid);
        if (sending.size === 0) set({ saving: 'saved' });
      },
      () => set({ saving: 'error', message: '계정의 여행을 불러오지 못했어요. 잠시 후 새로고침해 주세요.' }),
    );
    const stopStore = usePlaceStore.subscribe(() => {
      clearTimeout(timer);
      timer = setTimeout(() => push(uid), PUSH_DELAY_MS);
    });
    stopSync = () => {
      stopWatch();
      stopStore();
    };
  };

  /** 계정에서 받아 온 사본을 지우고 옮기지 않았던 여행을 되돌린다. 저장하지 못한 변경은 남긴다 */
  const leaveAccount = () => {
    stop();
    const meta = read<SyncMeta>(SYNC_KEY);
    if (!meta) return;
    const unsaved = ownFolders().filter((f) => serialize(f) !== meta.base[f.id]);
    const guests = read<Folder[]>(GUEST_KEY) ?? [];
    const taken = new Set(unsaved.map((f) => f.id));
    setFolders([...unsaved, ...guests.filter((f) => !taken.has(f.id))]);
    localStorage.removeItem(SYNC_KEY);
    localStorage.removeItem(GUEST_KEY);
    base = {};
  };

  const handleUser = (user: UserType | null) => {
    if (!user) {
      useShareStore.getState().disconnect();
      leaveAccount();
      set({ status: 'signed-out', user: null, pendingCount: 0 });
      return;
    }
    if (get().user?.uid === user.uid) return;
    const meta = read<SyncMeta>(SYNC_KEY);
    if (meta && meta.uid !== user.uid) leaveAccount();
    if (cloud?.share) useShareStore.getState().connect(cloud.share, user);
    const { length } = ownFolders();
    const ask = meta?.uid !== user.uid && length > 0;
    set({ status: 'signed-in', user, pendingCount: ask ? length : 0, message: null });
    if (!ask) start(user.uid);
  };

  return {
    status: cloudConfigured ? 'loading' : 'off',
    user: null,
    saving: 'saved',
    pendingCount: 0,
    message: null,

    init: async (load) => {
      if (!load && !cloudConfigured) return;
      try {
        cloud = await (load ?? loadCloud)();
        cloud.onUser(handleUser);
      } catch {
        set({ status: 'off' });
      }
    },

    signIn: async () => {
      set({ message: null });
      try {
        await cloud?.signIn();
      } catch (error) {
        const code = (error as { code?: string }).code;
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;
        set({
          message:
            code === 'auth/popup-blocked'
              ? '로그인 창이 막혔어요. 팝업을 허용한 뒤 다시 눌러 주세요.'
              : '로그인하지 못했어요. 잠시 후 다시 시도해 주세요.',
        });
      }
    },

    signOut: async () => {
      const { user, pendingCount } = get();
      if (!user || !cloud) return;
      set({ message: null });
      await useShareStore.getState().release();
      if (pendingCount === 0) {
        try {
          push(user.uid);
          await Promise.race([
            Promise.all([...sending.values()].map((s) => s.done)),
            new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), FLUSH_TIMEOUT_MS)),
          ]);
          if (!ready) throw new Error('not synced');
        } catch {
          set({ message: '아직 저장하지 못한 변경이 있어 로그아웃하지 못했어요. 인터넷 연결을 확인해 주세요.' });
          return;
        }
        leaveAccount();
      }
      await cloud.signOut();
    },

    answerMigrate: (move) => {
      const { user } = get();
      if (!user) return;
      if (!move) {
        localStorage.setItem(GUEST_KEY, JSON.stringify(ownFolders()));
        setFolders([]);
      }
      set({ pendingCount: 0 });
      start(user.uid);
    },

    deleteAccount: async () => {
      const { user } = get();
      if (!user || !cloud) return;
      set({ message: null });
      try {
        await cloud.reauthenticate();
      } catch {
        set({ message: '본인 확인을 마치지 않아 삭제하지 않았어요.' });
        return;
      }
      try {
        stop();
        await useShareStore.getState().removeAll();
        await cloud.deleteAllTrips(user.uid);
      } catch {
        // 일부만 지워졌을 수 있다. 기준을 비워 브라우저의 여행을 다시 올린다
        base = {};
        saveMeta(user.uid);
        start(user.uid);
        set({ message: '계정을 삭제하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.' });
        return;
      }
      // 지운 여행은 저장 전 변경으로 보지 않는다
      setFolders([]);
      base = {};
      saveMeta(user.uid);
      leaveAccount();
      try {
        await cloud.deleteUser();
      } catch {
        set({ message: '저장한 여행은 지웠지만 계정은 남았어요. 다시 로그인해서 한 번 더 삭제해 주세요.' });
        await cloud.signOut();
      }
    },

    dismissMessage: () => set({ message: null }),
  };
});
