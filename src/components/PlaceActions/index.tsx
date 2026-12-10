import clsx from 'clsx';
import { Pin, X } from 'lucide-react';
import { usePlaceStore } from '../../store/usePlaceStore';
import type { Place } from '../../types';
import styles from './style.module.scss';

/** 장소마다 붙는 [꼭 가기]·[빼기] */
export function PlaceActions({ folderId, place }: { folderId: string; place: Place }) {
  const togglePinned = usePlaceStore((s) => s.togglePinned);
  const removePlace = usePlaceStore((s) => s.removePlaceFromFolder);
  const isPinned = place.pinned !== false;

  return (
    <span className={styles.actions}>
      <button
        type="button"
        className={clsx(styles.button, { [styles.pinned]: isPinned })}
        aria-pressed={isPinned}
        aria-label={`${place.name} 꼭 가기`}
        onClick={() => togglePinned(folderId, place.id)}
      >
        <Pin size={13} /> 꼭 가기
      </button>
      <button
        type="button"
        className={styles.button}
        aria-label={`${place.name} 빼기`}
        onClick={() => removePlace(folderId, place.id)}
      >
        <X size={13} /> 빼기
      </button>
    </span>
  );
}
