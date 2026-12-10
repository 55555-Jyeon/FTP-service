import { ChevronRight } from 'lucide-react';
import { findAirport } from '../../lib/airports';
import { tripHash } from '../../lib/route';
import { splitTrips, toDateString } from '../../lib/trip';
import { useDraftStore } from '../../store/useDraftStore';
import { usePlaceStore } from '../../store/usePlaceStore';
import type { Folder } from '../../types';
import { TripForm, type TripRangeType } from '../TripForm';
import styles from './style.module.scss';

const shortDate = (date: string) => date.slice(5).replace('-', '/');

function TripLink({ folder }: { folder: Folder }) {
  const { trip } = folder;
  return (
    <a className={styles.trip} href={tripHash(folder.id)}>
      <span className={styles.name}>{folder.name}</span>
      <span className={styles.meta}>
        {trip ? `${trip.startDate.slice(0, 4)}.${shortDate(trip.startDate)} ~ ${shortDate(trip.endDate)}` : '날짜 미정'}
        {' · '}장소 {folder.places.length}곳
      </span>
      <ChevronRight size={18} className={styles.arrow} />
    </a>
  );
}

function TripLinks({ folders }: { folders: Folder[] }) {
  return (
    <ul>
      {folders.map((folder) => (
        <li key={folder.id}>
          <TripLink folder={folder} />
        </li>
      ))}
    </ul>
  );
}

export function HomePage() {
  const folders = usePlaceStore((s) => s.folders);
  const createTrip = usePlaceStore((s) => s.createTrip);
  const startDraft = useDraftStore((s) => s.start);
  const { upcoming, past } = splitTrips(folders, toDateString(new Date()));
  const [next, ...others] = upcoming;

  const handleCreate = (range: TripRangeType, concept: string) => {
    const destination = findAirport(range.destinationCode);
    if (!destination) return;
    const id = createTrip(destination.city, destination.country, range, concept);
    if (concept) void startDraft(id);
    window.location.hash = tripHash(id);
  };

  return (
    <div className={styles.home}>
      <section className={styles.search}>
        <h2>어디로 떠나세요?</h2>
        <TripForm submitLabel="계획 시작" draftLabel="초안 만들기" onSubmit={handleCreate} />
      </section>

      {next && (
        <section className={styles.section}>
          <h3>계획 마저 짜기</h3>
          <TripLink folder={next} />
          {others.length > 0 && (
            <details>
              <summary>계획 중인 다른 여행 ({others.length})</summary>
              <TripLinks folders={others} />
            </details>
          )}
        </section>
      )}

      {past.length > 0 && (
        <details className={styles.section}>
          <summary>지난 여행 ({past.length})</summary>
          <TripLinks folders={past} />
        </details>
      )}
    </div>
  );
}
