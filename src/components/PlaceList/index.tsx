import { BedDouble, MapPin } from 'lucide-react';
import { usePlaceStore } from '../../store/usePlaceStore';
import type { Folder } from '../../types';
import { PlaceActions } from '../PlaceActions';
import { SparePrompt } from '../SparePrompt';
import styles from './style.module.scss';

interface PlaceListProps {
  folder: Folder;
}

export function PlaceList({ folder }: PlaceListProps) {
  const restorePlace = usePlaceStore((s) => s.restorePlace);
  const setLodging = usePlaceStore((s) => s.setLodging);
  const excluded = folder.excluded ?? [];

  return (
    <div className={styles.wrap}>
      <h3>저장된 장소 ({folder.places.length})</h3>
      {folder.places.length === 0 ? (
        <p className={styles.empty}>위에서 장소를 검색해 담아 보세요.</p>
      ) : (
        <ul className={styles.list}>
          {folder.places.map((place) => (
            <li key={place.id} className={styles.item}>
              <MapPin className={styles.pin} size={20} />
              <div className={styles.info}>
                <span className={styles.name}>{place.name}</span>
                <span className={styles.category}>
                  {[place.category, place.localName].filter(Boolean).join(' · ')}
                </span>
              </div>
              <button
                type="button"
                className={styles.lodging}
                aria-label={`${place.name}을(를) 숙소로 지정`}
                title="숙소로 지정"
                onClick={() => setLodging(folder.id, place)}
              >
                <BedDouble size={16} />
              </button>
              <span className={styles.itemActions}>
                <PlaceActions folderId={folder.id} place={place} />
              </span>
            </li>
          ))}
        </ul>
      )}
      <SparePrompt folder={folder} />
      {excluded.length > 0 && (
        <details className={styles.excluded}>
          <summary>뺀 곳 ({excluded.length})</summary>
          <ul>
            {excluded.map((place) => (
              <li key={place.id}>
                <span>{place.name}</span>
                <button type="button" onClick={() => restorePlace(folder.id, place.id)}>
                  다시 담기
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
