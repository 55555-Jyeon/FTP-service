import * as Dialog from '@radix-ui/react-dialog';
import clsx from 'clsx';
import styles from './style.module.scss';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  destructive?: boolean;
  /** Esc나 바깥을 눌러 닫을 수 있는지. 답이 꼭 필요한 질문은 닫지 않는다 */
  dismissible?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog(props: ConfirmDialogProps) {
  const { open, title, description, confirmLabel, cancelLabel, destructive, dismissible } = props;
  const keepOpen = (event: Event) => {
    if (!dismissible) event.preventDefault();
  };

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && props.onCancel()}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content className={styles.dialog} onEscapeKeyDown={keepOpen} onInteractOutside={keepOpen}>
          <Dialog.Title className={styles.title}>{title}</Dialog.Title>
          <Dialog.Description className={styles.description}>{description}</Dialog.Description>
          <div className={styles.actions}>
            <button type="button" className={styles.secondary} onClick={props.onCancel}>
              {cancelLabel}
            </button>
            <button
              type="button"
              className={clsx(styles.primary, { [styles.destructive]: destructive })}
              onClick={props.onConfirm}
            >
              {confirmLabel}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
