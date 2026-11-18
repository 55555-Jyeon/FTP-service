import { Navigation } from 'lucide-react';
import { FolderHeader } from './components/FolderHeader';
import { FolderSidebar } from './components/FolderSidebar';
import { LodgingCard } from './components/LodgingCard';
import { MapView } from './components/MapView';
import { PlaceList } from './components/PlaceList';
import { PlaceSearch } from './components/PlaceSearch';
import { Planner } from './components/Planner';
import { usePlaceStore } from './store/usePlaceStore';
import styles from './App.module.scss';

export default function App() {
  const selectedFolder = usePlaceStore((s) => s.folders.find((f) => f.id === s.selectedFolderId));

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>
          <Navigation /> Travel Scrap & AI Planner
        </h1>
        <p>저장한 장소 폴더를 동선별로 묶어 여행 일정을 짜 드려요.</p>
      </header>

      <main className={styles.layout}>
        <FolderSidebar />

        <section className={styles.content}>
          {selectedFolder ? (
            <div key={selectedFolder.id}>
              <FolderHeader folder={selectedFolder} />
              <PlaceSearch folder={selectedFolder} />
              <LodgingCard folder={selectedFolder} />
              <PlaceList folder={selectedFolder} />
              {(selectedFolder.places.length > 0 || selectedFolder.lodging) && (
                <MapView
                  places={selectedFolder.places}
                  lodging={selectedFolder.lodging ?? null}
                  itinerary={selectedFolder.itinerary}
                />
              )}
              <Planner folder={selectedFolder} />
            </div>
          ) : (
            <p className={styles.empty}>폴더를 선택하거나 새로 만들어 주세요.</p>
          )}
        </section>
      </main>
    </div>
  );
}
