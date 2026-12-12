import { PlaneLanding, PlaneTakeoff } from 'lucide-react';
import { findAirport } from '../../lib/airports';
import { useCanEdit, usePlaceStore } from '../../store/usePlaceStore';
import type { TripInfo } from '../../types';
import styles from './style.module.scss';

interface FlightCardProps {
  folderId: string;
  trip: TripInfo;
}

/** 항공편 시각(선택). 넣으면 첫날·마지막 날 장소 수를 줄여 짠다 */
export function FlightCard({ folderId, trip }: FlightCardProps) {
  const setTrip = usePlaceStore((s) => s.setTrip);
  const canEdit = useCanEdit(folderId);
  const origin = findAirport(trip.originCode)?.city ?? trip.originCode;
  const destination = findAirport(trip.destinationCode)?.city ?? trip.destinationCode;

  const rows = [
    {
      title: '가는 편',
      Icon: PlaneLanding,
      route: `${origin} → ${destination}`,
      timeKey: 'arrivalTime',
      timeLabel: '도착 시각',
      flightKey: 'outboundFlight',
    },
    {
      title: '오는 편',
      Icon: PlaneTakeoff,
      route: `${destination} → ${origin}`,
      timeKey: 'departureTime',
      timeLabel: '출발 시각',
      flightKey: 'returnFlight',
    },
  ] as const;

  return (
    <div className={styles.wrap}>
      <h3>항공편</h3>
      <ul className={styles.list}>
        {rows.map(({ title, Icon, route, timeKey, timeLabel, flightKey }) => (
          <li key={title} className={styles.row}>
            <div className={styles.title}>
              <Icon size={18} />
              <span>
                {title} <small>{route}</small>
              </span>
            </div>
            <label>
              <span>{timeLabel}</span>
              <input
                type="time"
                disabled={!canEdit}
                value={trip[timeKey] ?? ''}
                onChange={(e) => setTrip(folderId, { ...trip, [timeKey]: e.target.value })}
              />
            </label>
            <label>
              <span>편명 (선택)</span>
              <input
                placeholder="예: KE703"
                maxLength={10}
                disabled={!canEdit}
                value={trip[flightKey] ?? ''}
                onChange={(e) => setTrip(folderId, { ...trip, [flightKey]: e.target.value })}
              />
            </label>
          </li>
        ))}
      </ul>
      <p className={styles.note}>
        현지 시각으로 넣어 주세요. 도착 1시간 30분 뒤부터, 출발 3시간 전까지를 돌아볼 수 있는 시간으로 봐요.
      </p>
    </div>
  );
}
