import { BedDouble, MapPin, Trash2 } from 'lucide-react';
import { usePlaceStore } from '../../store/usePlaceStore';
import type { Folder } from '../../types';
import styles from './style.module.scss';

interface PlaceListProps {
  folder: Folder;
}

export function PlaceList({ folder }: PlaceListProps) {
  const removePlaceFromFolder = usePlaceStore((s) => s.removePlaceFromFolder);
  const setLodging = usePlaceStore((s) => s.setLodging);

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
              <button
                type="button"
                className={styles.remove}
                aria-label={`${place.name} 삭제`}
                onClick={() => removePlaceFromFolder(folder.id, place.id)}
              >
                <Trash2 size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
