import { useEffect } from 'react';
import { Navigation } from 'lucide-react';
import clsx from 'clsx';
import { AccountMenu, AccountMessage } from './components/Account';
import { HomePage } from './components/HomePage';
import { JoinPage } from './components/JoinPage';
import { MyTripsPage } from './components/MyTripsPage';
import { TripInfoPage } from './components/TripInfoPage';
import { TripPage } from './components/TripPage';
import { HOME_HASH, TRIPS_HASH, useRoute } from './lib/route';
import { useDraftStore } from './store/useDraftStore';
import { useShareStore } from './store/useShareStore';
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

  useEffect(
    function finishEditingOtherTrips() {
      useShareStore.getState().releaseExcept(tripId);
    },
    [tripId],
  );

  useEffect(function watchActivityAndClose() {
    const { touch, release } = useShareStore.getState();
    const leave = () => void release();
    const activity = ['pointerdown', 'keydown', 'wheel', 'touchmove'];
    activity.forEach((type) => window.addEventListener(type, touch, { passive: true }));
    window.addEventListener('pagehide', leave);
    return () => {
      activity.forEach((type) => window.removeEventListener(type, touch));
      window.removeEventListener('pagehide', leave);
    };
  }, []);

  const isPlan = route.name === 'trip' && route.view === 'plan';

  return (
    <>
      <header className={styles.bar}>
        <a className={styles.logo} href={HOME_HASH}>
          <Navigation size={18} />
          <span>
            Travel Scrap<span className={styles.logoRest}> & AI Planner</span>
          </span>
        </a>
        <div className={styles.actions}>
          <a
            className={clsx(styles.link, { [styles.current]: route.name === 'trips' })}
            href={TRIPS_HASH}
            aria-current={route.name === 'trips' ? 'page' : undefined}
          >
            내 여행
          </a>
          <AccountMenu />
        </div>
      </header>
      <AccountMessage />

      <main className={clsx(styles.page, { [styles.wide]: isPlan })}>
        {route.name === 'trip' ? (
          route.view === 'info' ? (
            <TripInfoPage key={route.id} id={route.id} />
          ) : (
            <TripPage key={route.id} id={route.id} />
          )
        ) : route.name === 'join' ? (
          <JoinPage key={route.id} id={route.id} />
        ) : route.name === 'trips' ? (
          <MyTripsPage />
        ) : (
          <HomePage />
        )}
      </main>
    </>
  );
}
