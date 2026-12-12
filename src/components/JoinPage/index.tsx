import { useState } from 'react';
import { Users } from 'lucide-react';
import { HOME_HASH, tripHash } from '../../lib/route';
import { useAccountStore } from '../../store/useAccountStore';
import { useShareStore } from '../../store/useShareStore';
import styles from './style.module.scss';

/** 초대 링크를 연 화면 */
export function JoinPage({ id }: { id: string }) {
  const status = useAccountStore((s) => s.status);
  const signIn = useAccountStore((s) => s.signIn);
  const { me, join, message } = useShareStore();
  const [working, setWorking] = useState(false);

  const handleJoin = async () => {
    setWorking(true);
    if (await join(id)) window.location.replace(tripHash(id));
    setWorking(false);
  };

  return (
    <section className={styles.join}>
      <Users size={32} />
      <h1>여행에 초대받았어요</h1>
      {status === 'off' ? (
        <p>지금은 로그인을 쓸 수 없어 참여할 수 없어요.</p>
      ) : (
        <>
          <p>참여하면 일정을 함께 보고 고칠 수 있어요. 함께하는 사람에게는 구글 계정 이름이 보여요.</p>
          {status === 'loading' ? (
            <p>불러오는 중…</p>
          ) : me ? (
            <button type="button" disabled={working} onClick={() => void handleJoin()}>
              {working ? '참여하는 중' : '참여하기'}
            </button>
          ) : (
            <button type="button" onClick={() => void signIn()}>
              구글 로그인하고 참여
            </button>
          )}
        </>
      )}
      {message && <p role="alert">{message}</p>}
      <a href={HOME_HASH}>홈으로</a>
    </section>
  );
}
