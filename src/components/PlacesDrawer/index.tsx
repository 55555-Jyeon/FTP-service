import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { Folder } from '../../types';
import { DraftPanel } from '../DraftPanel';
import { PlaceList } from '../PlaceList';
import { PlaceSearch } from '../PlaceSearch';
import styles from './style.module.scss';

interface PlacesDrawerProps {
  folder: Folder;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** 장소 담기 서랍: 컨셉·AI 추천, 검색, 저장된 장소 */
export function PlacesDrawer({ folder, open, onOpenChange }: PlacesDrawerProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content className={styles.drawer} aria-describedby={undefined}>
          <div className={styles.head}>
            <Dialog.Title className={styles.title}>장소 담기</Dialog.Title>
            <Dialog.Close className={styles.close} aria-label="닫기">
              <X size={20} />
            </Dialog.Close>
          </div>
          {folder.trip && <DraftPanel folder={folder} />}
          <PlaceSearch folder={folder} />
          <PlaceList folder={folder} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
