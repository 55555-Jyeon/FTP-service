import { useEffect } from 'react';
import { HOME_HASH } from '../../lib/route';
import { usePlaceStore } from '../../store/usePlaceStore';
import { DraftPanel } from '../DraftPanel';
import { FlightCard } from '../FlightCard';
import { LodgingCard } from '../LodgingCard';
import { MapView } from '../MapView';
import { PlaceList } from '../PlaceList';
import { PlaceSearch } from '../PlaceSearch';
import { Planner } from '../Planner';
import { TripHeader } from '../TripHeader';
import styles from './style.module.scss';

export function TripPage({ id }: { id: string }) {
  const folder = usePlaceStore((s) => s.folders.find((f) => f.id === id));

  useEffect(
    function leaveMissingTrip() {
      if (!folder) window.location.replace(HOME_HASH);
    },
    [folder],
  );

  if (!folder) return null;

  return (
    <section className={styles.content}>
      <TripHeader folder={folder} />
      {folder.trip && <DraftPanel folder={folder} />}
      {folder.trip && <FlightCard folderId={folder.id} trip={folder.trip} />}
      <LodgingCard folder={folder} />
      <h3 className={styles.heading}>가고 싶은 장소</h3>
      <PlaceSearch folder={folder} />
      <PlaceList folder={folder} />
      {(folder.places.length > 0 || folder.lodging) && (
        <MapView places={folder.places} lodging={folder.lodging ?? null} itinerary={folder.itinerary} />
      )}
      <Planner folder={folder} />
    </section>
  );
}
