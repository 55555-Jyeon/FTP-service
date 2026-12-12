import { ArrowLeft, BedDouble, Plane, Plus } from 'lucide-react';
import { TRIPS_HASH, tripInfoHash } from '../../lib/route';
import { flightSummary, tripPeriod } from '../../lib/summary';
import { useCanEdit } from '../../store/usePlaceStore';
import type { Folder } from '../../types';
import styles from './style.module.scss';

interface PlanHeaderProps {
  folder: Folder;
  onAddPlaces: () => void;
}

/** 계획 화면 머리: 여행 이름과 예약 정보 한 줄 요약. 요약을 누르면 예약 정보로 간다 */
export function PlanHeader({ folder, onAddPlaces }: PlanHeaderProps) {
  const { trip, lodging } = folder;
  const canEdit = useCanEdit(folder.id);
  const infoHref = tripInfoHash(folder.id);
  return (
    <div className={styles.head}>
      <a className={styles.back} href={TRIPS_HASH} aria-label="내 여행으로">
        <ArrowLeft size={18} />
      </a>
      <div className={styles.title}>
        <h1>{folder.name}</h1>
        <p>{trip ? tripPeriod(trip) : folder.country}</p>
      </div>
      <div className={styles.chips}>
        <a className={styles.chip} href={infoHref}>
          <Plane size={14} /> {trip ? flightSummary(trip) ?? '항공 시각 넣기' : '출발지·도착지·날짜 넣기'}
        </a>
        <a className={styles.chip} href={infoHref}>
          <BedDouble size={14} /> <span>{lodging?.name ?? '숙소 정하기'}</span>
        </a>
        <a className={styles.chip} href={infoHref}>
          예약 정보
        </a>
      </div>
      {canEdit && (
        <button type="button" className={styles.add} onClick={onAddPlaces}>
          <Plus size={16} /> 장소 담기
        </button>
      )}
    </div>
  );
}
