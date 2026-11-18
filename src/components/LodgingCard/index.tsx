import { BedDouble, X } from 'lucide-react';
import { usePlaceStore } from '../../store/usePlaceStore';
import type { Folder } from '../../types';
import styles from './style.module.scss';

interface LodgingCardProps {
  folder: Folder;
}

/** 폴더의 숙소 표시·해제. 지정은 검색 결과나 저장된 장소의 "숙소로" 버튼으로 한다 */
export function LodgingCard({ folder }: LodgingCardProps) {
  const setLodging = usePlaceStore((s) => s.setLodging);
  const lodging = folder.lodging;

  return (
    <div className={styles.wrap}>
      <h3>숙소</h3>
      {lodging ? (
        <div className={styles.card}>
          <BedDouble className={styles.icon} size={20} />
          <div className={styles.info}>
            <span className={styles.name}>
              {lodging.name}
              {lodging.localName && <span className={styles.localName}>{lodging.localName}</span>}
            </span>
            {lodging.address && <span className={styles.address}>{lodging.address}</span>}
          </div>
          <button
            type="button"
            className={styles.remove}
            aria-label="숙소 지정 해제"
            onClick={() => setLodging(folder.id, null)}
          >
            <X size={16} />
          </button>
        </div>
      ) : (
        <p className={styles.empty}>
          숙소를 지정하면 매일 숙소에서 출발해 숙소로 돌아오는 일정으로 짜 드려요. 검색 결과나 저장된 장소에서{' '}
          <BedDouble size={14} className={styles.inlineIcon} /> 숙소로를 눌러 지정하세요.
        </p>
      )}
    </div>
  );
}
