import { useEffect } from 'react';
import { Navigation } from 'lucide-react';
import { HomePage } from './components/HomePage';
import { TripPage } from './components/TripPage';
import { HOME_HASH, useRoute } from './lib/route';
import { useDraftStore } from './store/useDraftStore';
import styles from './App.module.scss';

export default function App() {
  const route = useRoute();
  const tripId = route.name === 'trip' ? route.id : null;
  const cancelExcept = useDraftStore((s) => s.cancelExcept);

  useEffect(
    function cancelDraftOfOtherTrips() {
      cancelExcept(tripId);
    },
    [tripId, cancelExcept],
  );

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>
          <a href={HOME_HASH}>
            <Navigation /> Travel Scrap & AI Planner
          </a>
        </h1>
        <p>가는 곳과 날짜를 넣으면 저장한 장소를 동선별로 묶어 드려요.</p>
      </header>

      <main>{route.name === 'trip' ? <TripPage key={route.id} id={route.id} /> : <HomePage />}</main>
    </div>
  );
}
