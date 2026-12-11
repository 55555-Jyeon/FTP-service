import type { SnapshotType } from './sync';

export interface UserType {
  uid: string;
  email: string;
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

  return {
    onUser: (listener) =>
      auth.onAuthStateChanged(session, (user) =>
        listener(user ? { uid: user.uid, email: user.email ?? '' } : null),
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
