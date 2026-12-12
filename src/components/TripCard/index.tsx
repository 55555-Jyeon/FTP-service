import { ChevronRight } from 'lucide-react';
import { findAirport } from '../../lib/airports';
import { tripHash } from '../../lib/route';
import { flightSummary } from '../../lib/summary';
import { usePlaceStore } from '../../store/usePlaceStore';
import type { Folder } from '../../types';
import styles from './style.module.scss';

const dotted = (date: string) => date.replace(/-/g, '.');

/** 여행 하나를 여는 카드. showFlight면 항공편 입력 여부도 보여 준다 */
export function TripCard({ folder, showFlight }: { folder: Folder; showFlight?: boolean }) {
  const { trip } = folder;
  const shared = usePlaceStore((s) => s.sharedIds.includes(folder.id));
  const destination = trip && findAirport(trip.destinationCode)?.city;
  return (
    <a className={styles.trip} href={tripHash(folder.id)}>
      <span className={styles.name}>
        {folder.name}
        {destination && destination !== folder.name && <small> · {destination}</small>}
      </span>
      <span className={styles.meta}>
        {trip ? `${dotted(trip.startDate)} ~ ${dotted(trip.endDate).slice(5)}` : '날짜 미정'}
        {' · '}장소 {folder.places.length}곳
        {shared && ' · 함께'}
        {showFlight && trip && ` · ${flightSummary(trip) ? '항공편 입력됨' : '항공편 없음'}`}
      </span>
      <ChevronRight size={18} className={styles.arrow} />
    </a>
  );
}
