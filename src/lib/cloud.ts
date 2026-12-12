import type { LockType, SharedDocType } from './share';
import type { SnapshotType } from './sync';

export interface UserType {
  uid: string;
  email: string;
  /** 함께 짜는 사람에게 보이는 이름 */
  name?: string;
}

export type HolderType = Omit<LockType, 'at'>;

/** 함께 짜는 여행. 누가 쓸 수 있는지는 firestore.rules가 지킨다 */
export interface ShareCloudType {
  /** 내가 참여한 여행 전체가 바뀔 때마다 알려 준다 */
  watch: (uid: string, listener: (docs: SharedDocType[]) => void, onError: () => void) => () => void;
  create: (id: string, data: string, owner: { uid: string; name: string }) => Promise<void>;
  join: (id: string, me: { uid: string; name: string }) => Promise<void>;
  leave: (id: string, uid: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  /** 수정 권한을 얻고 최신 여행 JSON을 돌려준다. 다른 사람이 수정 중이면 실패한다 */
  acquire: (id: string, holder: HolderType) => Promise<string>;
  /** data가 있으면 저장하고, 수정 권한의 시각을 갱신한다 */
  write: (id: string, holder: HolderType, data: string | null) => Promise<void>;
  /** 남은 변경을 저장하면서 수정 권한을 놓는다 */
  release: (id: string, data: string | null) => Promise<void>;
}

/** 로그인과 계정 저장. 시험에서는 가짜로 바꿔 끼운다 */
export interface CloudType {
  onUser: (listener: (user: UserType | null) => void) => () => void;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  /** 서버에서 확인된 전체 목록이 바뀔 때마다 알려 준다 */
  watchTrips: (uid: string, listener: (trips: SnapshotType) => void, onError: () => void) => () => void;
  writeTrip: (uid: string, id: string, json: string) => Promise<void>;
  deleteTrip: (uid: string, id: string) => Promise<void>;
  /** 계정 삭제처럼 중요한 일 전에 본인인지 다시 확인한다 */
  reauthenticate: () => Promise<void>;
  deleteAllTrips: (uid: string) => Promise<void>;
  deleteUser: () => Promise<void>;
  share?: ShareCloudType;
}

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

/** 설정 값이 없으면 로그인 기능을 숨긴다 */
export const cloudConfigured = Object.values(config).every(Boolean);

/** Firebase는 크기가 커서 필요할 때 따로 내려받는다 */
export async function loadCloud(): Promise<CloudType> {
  const [{ initializeApp }, auth, store] = await Promise.all([
    import('firebase/app'),
    import('firebase/auth'),
    import('firebase/firestore'),
  ]);
  const app = initializeApp(config);
  const session = auth.getAuth(app);
  const db = store.getFirestore(app);
  const provider = new auth.GoogleAuthProvider();
  const trips = (uid: string) => store.collection(db, 'users', uid, 'trips');
  const tripDoc = (uid: string, id: string) => store.doc(db, 'users', uid, 'trips', id);

  const sharedDoc = (id: string) => store.doc(db, 'shared', id);
  const lockOf = (holder: HolderType) => ({ ...holder, at: store.serverTimestamp() });
  const share: ShareCloudType = {
    watch: (uid, listener, onError) =>
      store.onSnapshot(
        store.query(store.collection(db, 'shared'), store.where('members', 'array-contains', uid)),
        { includeMetadataChanges: true },
        (snapshot) => {
          // 캐시만 보고 '없어진 여행'으로 판단하지 않는다
          if (snapshot.metadata.fromCache) return;
          listener(
            snapshot.docs.map((d) => {
              const v = d.data({ serverTimestamps: 'estimate' });
              return {
                id: d.id,
                data: String(v.data),
                ownerUid: String(v.ownerUid),
                members: v.members as string[],
                names: (v.names ?? {}) as Record<string, string>,
                lock: v.lock ? { ...v.lock, at: v.lock.at.toMillis() } : null,
              };
            }),
          );
        },
        onError,
      ),
    create: (id, data, owner) =>
      store.setDoc(sharedDoc(id), {
        data,
        ownerUid: owner.uid,
        members: [owner.uid],
        names: { [owner.uid]: owner.name },
        lock: null,
        updatedAt: store.serverTimestamp(),
      }),
    join: (id, me) =>
      store.updateDoc(sharedDoc(id), { members: store.arrayUnion(me.uid), [`names.${me.uid}`]: me.name }),
    leave: (id, uid) =>
      store.updateDoc(sharedDoc(id), { members: store.arrayRemove(uid), [`names.${uid}`]: store.deleteField() }),
    remove: (id) => store.deleteDoc(sharedDoc(id)),
    // 트랜잭션은 오프라인이면 실패하므로, 연결 없이 수정을 시작하지 않는다
    acquire: (id, holder) =>
      store.runTransaction(db, async (tx) => {
        const snapshot = await tx.get(sharedDoc(id));
        tx.update(sharedDoc(id), { lock: lockOf(holder) });
        return String(snapshot.data()?.data);
      }),
    write: (id, holder, data) =>
      store.updateDoc(sharedDoc(id), {
        lock: lockOf(holder),
        ...(data === null ? {} : { data, updatedAt: store.serverTimestamp() }),
      }),
    release: (id, data) =>
      store.updateDoc(sharedDoc(id), {
        lock: null,
        ...(data === null ? {} : { data, updatedAt: store.serverTimestamp() }),
      }),
  };

  return {
    share,
    onUser: (listener) =>
      auth.onAuthStateChanged(session, (user) =>
        listener(
          user
            ? { uid: user.uid, email: user.email ?? '', name: user.displayName || user.email?.split('@')[0] || '' }
            : null,
        ),
      ),
    signIn: async () => {
      await auth.signInWithPopup(session, provider);
    },
    signOut: () => auth.signOut(session),
    watchTrips: (uid, listener, onError) =>
      store.onSnapshot(
        trips(uid),
        { includeMetadataChanges: true },
        (snapshot) => {
          // 아직 서버가 확인하지 않은 값으로는 비교하지 않는다
          if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
          listener(Object.fromEntries(snapshot.docs.map((d) => [d.id, String(d.data().data)])));
        },
        onError,
      ),
    writeTrip: (uid, id, json) => store.setDoc(tripDoc(uid, id), { data: json, updatedAt: store.serverTimestamp() }),
    deleteTrip: (uid, id) => store.deleteDoc(tripDoc(uid, id)),
    reauthenticate: async () => {
      if (session.currentUser) await auth.reauthenticateWithPopup(session.currentUser, provider);
    },
    deleteAllTrips: async (uid) => {
      const snapshot = await store.getDocs(trips(uid));
      await Promise.all(snapshot.docs.map((d) => store.deleteDoc(d.ref)));
    },
    deleteUser: async () => {
      if (session.currentUser) await auth.deleteUser(session.currentUser);
    },
  };
}
