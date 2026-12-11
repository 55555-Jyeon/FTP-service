import { useEffect } from 'react';
import { TRIPS_HASH, tripHash } from '../../lib/route';
import { usePlaceStore } from '../../store/usePlaceStore';
import { FlightCard } from '../FlightCard';
import { LodgingCard } from '../LodgingCard';
import { TripHeader } from '../TripHeader';
import styles from './style.module.scss';

/** 예약 정보: 이름·구간·날짜, 항공편, 숙소 */
export function TripInfoPage({ id }: { id: string }) {
  const folder = usePlaceStore((s) => s.folders.find((f) => f.id === id));

  useEffect(
    function leaveMissingTrip() {
      if (!folder) window.location.replace(TRIPS_HASH);
    },
    [folder],
  );

  if (!folder) return null;

  return (
    <section className={styles.content}>
      <TripHeader folder={folder} />
      {folder.trip && <FlightCard folderId={folder.id} trip={folder.trip} />}
      <LodgingCard folder={folder} />
      <a className={styles.toPlan} href={tripHash(folder.id)}>
        일정 보기
      </a>
    </section>
  );
}
