import * as Menu from '@radix-ui/react-dropdown-menu';
import { CircleUserRound, LogOut, Trash2, X } from 'lucide-react';
import clsx from 'clsx';
import { useState } from 'react';
import { useAccountStore, type SavingType } from '../../store/useAccountStore';
import { ConfirmDialog } from './ConfirmDialog';
import styles from './style.module.scss';

const SAVING_TEXT: Record<SavingType, string> = { saving: '저장 중…', saved: '저장됨', error: '저장 실패' };

/** 상단바의 로그인·계정 메뉴와, 계정에 관한 확인창 */
export function AccountMenu() {
  const { status, user, saving, pendingCount, signIn, signOut, answerMigrate, deleteAccount } = useAccountStore();
  const [deleting, setDeleting] = useState(false);

  if (status === 'off' || status === 'loading') return null;
  if (status === 'signed-out' || !user) {
    return (
      <button type="button" className={styles.signIn} onClick={() => void signIn()}>
        로그인
      </button>
    );
  }

  return (
    <>
      <span className={clsx(styles.saving, { [styles.failed]: saving === 'error' })} role="status">
        {pendingCount === 0 && SAVING_TEXT[saving]}
      </span>
      <Menu.Root>
        <Menu.Trigger className={styles.trigger} aria-label="내 계정">
          <CircleUserRound size={20} />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content className={styles.menu} align="end" sideOffset={6}>
            <Menu.Label className={styles.email}>{user.email}</Menu.Label>
            <Menu.Item className={styles.item} onSelect={() => void signOut()}>
              <LogOut size={14} /> 로그아웃
            </Menu.Item>
            <Menu.Item className={clsx(styles.item, styles.danger)} onSelect={() => setDeleting(true)}>
              <Trash2 size={14} /> 계정 삭제
            </Menu.Item>
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>

      <ConfirmDialog
        open={pendingCount > 0}
        title="이 브라우저의 여행을 계정으로 옮길까요?"
        description={`여행 ${pendingCount}개가 있어요. 옮기면 다른 기기에서도 볼 수 있고, 옮기지 않으면 로그아웃했을 때 다시 보여요.`}
        confirmLabel="계정으로 옮기기"
        cancelLabel="옮기지 않기"
        onConfirm={() => answerMigrate(true)}
        onCancel={() => answerMigrate(false)}
      />
      <ConfirmDialog
        open={deleting}
        title="계정을 삭제할까요?"
        description="계정에 저장한 여행이 모두 지워지고 되돌릴 수 없어요. 본인 확인을 위해 구글 로그인 창이 한 번 더 열려요."
        confirmLabel="삭제"
        cancelLabel="취소"
        destructive
        onConfirm={() => {
          setDeleting(false);
          void deleteAccount();
        }}
        onCancel={() => setDeleting(false)}
        dismissible
      />
    </>
  );
}

/** 로그인·저장에서 생긴 문제를 알리는 띠 */
export function AccountMessage() {
  const { message, dismissMessage } = useAccountStore();
  if (!message) return null;
  return (
    <div className={styles.message} role="alert">
      {message}
      <button type="button" className={styles.close} aria-label="알림 닫기" onClick={dismissMessage}>
        <X size={16} />
      </button>
    </div>
  );
}
