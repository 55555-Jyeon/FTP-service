import { ExternalLink, Lightbulb } from 'lucide-react';
import clsx from 'clsx';
import { buildDirectionsUrl, MAX_WAYPOINTS } from '../../lib/googleMaps';
import type { Itinerary, Place } from '../../types';
import styles from './style.module.scss';

interface ItineraryViewProps {
  itinerary: Itinerary;
  places: Place[];
}

const formatKm = (km: number) => (km < 1 ? `${Math.round(km * 1000)}m` : `${km.toFixed(1)}km`);

export function ItineraryView({ itinerary, places }: ItineraryViewProps) {
  const byId = new Map(places.map((p) => [p.id, p]));

  return (
    <div className={styles.wrap}>
      <div className={styles.summaryRow}>
        <span className={clsx(styles.badge, { [styles.aiBadge]: itinerary.source === 'ai' })}>
          {itinerary.source === 'ai' ? 'AI 추천' : '거리 기반'}
        </span>
        {itinerary.summary && <p className={styles.summary}>{itinerary.summary}</p>}
      </div>

      <ol className={styles.days}>
        {itinerary.days.map((day) => {
          const route = day.placeIds.map((id) => byId.get(id)).filter((p): p is Place => Boolean(p));
          const mapUrl = buildDirectionsUrl(route);
          return (
            <li key={day.day} className={styles.day}>
              <div className={styles.dayHead}>
                <div>
                  <span className={styles.dayLabel}>Day {day.day}</span>
                  {day.theme && <span className={styles.theme}>{day.theme}</span>}
                </div>
                <span className={styles.total}>
                  {route.length}곳 · 이동 {formatKm(day.totalKm)}
                </span>
              </div>

              <ol className={styles.stops}>
                {route.map((place, i) => (
                  <li key={place.id} className={styles.stop}>
                    <span className={styles.order}>{i + 1}</span>
                    <div className={styles.stopInfo}>
                      <span className={styles.stopName}>{place.name}</span>
                      <span className={styles.stopCategory}>{place.category}</span>
                    </div>
                    {i < day.legKm.length && <span className={styles.leg}>다음까지 {formatKm(day.legKm[i])}</span>}
                  </li>
                ))}
              </ol>

              {day.tips && day.tips.length > 0 && (
                <ul className={styles.tips}>
                  {day.tips.map((tip) => (
                    <li key={tip}>
                      <Lightbulb size={14} /> {tip}
                    </li>
                  ))}
                </ul>
              )}

              {mapUrl && (
                <a className={styles.mapLink} href={mapUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink size={14} /> 구글 지도로 길찾기
                  {route.length > MAX_WAYPOINTS + 2 && ` (앞 ${MAX_WAYPOINTS + 2}곳까지)`}
                </a>
              )}
            </li>
          );
        })}
      </ol>
      <p className={styles.note}>거리는 직선 거리예요. 실제 이동 시간은 지도에서 확인하세요.</p>
    </div>
  );
}
