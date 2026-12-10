import { usePlaceStore } from '../../store/usePlaceStore';
import type { Folder } from '../../types';
import styles from './style.module.scss';

/** 방금 뺀 자리를 예비 후보로 채울지 묻는다 */
export function SparePrompt({ folder }: { folder: Folder }) {
  const lastRemoved = usePlaceStore((s) => s.lastRemoved);
  const fillFromSpare = usePlaceStore((s) => s.fillFromSpare);
  if (lastRemoved?.folderId !== folder.id) return null;
  const spare = folder.spares?.find((p) => p.category === lastRemoved.category) ?? folder.spares?.[0];
  if (!spare) return null;

  return (
    <div className={styles.prompt}>
      <p>
        빈자리에 <strong>{spare.name}</strong> 어때요?
        {spare.note && <span>{spare.note}</span>}
      </p>
      <button type="button" onClick={() => fillFromSpare(folder.id, lastRemoved.category)}>
        넣기
      </button>
    </div>
  );
}
