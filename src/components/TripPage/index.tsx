import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { CalendarDays, Map as MapIcon, Plus } from 'lucide-react';
import { useLeaveMissingTrip } from '../../lib/useLeaveMissingTrip';
import { useDraftStore } from '../../store/useDraftStore';
import { useCanEdit, usePlaceStore } from '../../store/usePlaceStore';
import { DayTabs } from '../DayTabs';
import { MapView } from '../MapView';
import { PlacesDrawer } from '../PlacesDrawer';
import { PlanHeader } from '../PlanHeader';
import { Planner } from '../Planner';
import { ShareBar } from '../ShareBar';
import styles from './style.module.scss';

/** 모바일에서 보는 쪽. 넓은 화면은 둘을 나란히 보여 준다 */
type MobileViewType = 'plan' | 'map';

export function TripPage({ id }: { id: string }) {
  const folder = usePlaceStore((s) => s.folders.find((f) => f.id === id));
  const job = useDraftStore((s) => s.jobs[id]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [view, setView] = useState<MobileViewType>('plan');
  const [focusDay, setFocusDay] = useState<number | null>(null);
  const createdAt = folder?.itinerary?.createdAt;

  const canEdit = useCanEdit(id);
  useLeaveMissingTrip(id, Boolean(folder));

  useEffect(
    function showAllDaysOfNewItinerary() {
      setFocusDay(null);
    },
    [createdAt],
  );

  if (!folder) return null;

  const days = folder.itinerary?.days.map((d) => d.day) ?? [];
  const hasPins = folder.places.length > 0 || Boolean(folder.lodging);

  return (
    <>
      <PlanHeader folder={folder} onAddPlaces={() => setDrawerOpen(true)} />
      <ShareBar folder={folder} />
      {job && !drawerOpen && (
        <p className={clsx(styles.job, { [styles.jobError]: job.status === 'error' })} role="status">
          {job.message}
        </p>
      )}

      <div className={styles.columns}>
        <div className={clsx(styles.plan, { [styles.hiddenOnMobile]: view !== 'plan' })}>
          {days.length > 1 && <DayTabs days={days} value={focusDay} label="일정에서 볼 일자" onChange={setFocusDay} />}
          <Planner folder={folder} focusDay={focusDay} />
          {canEdit && folder.places.length === 0 && (
            <button type="button" className={styles.emptyAdd} onClick={() => setDrawerOpen(true)}>
              <Plus size={16} /> 장소 담기
            </button>
          )}
        </div>

        <div className={clsx(styles.map, { [styles.hiddenOnMobile]: view !== 'map' })}>
          {hasPins ? (
            <MapView
              places={folder.places}
              lodging={folder.lodging ?? null}
              itinerary={folder.itinerary}
              focusDay={focusDay}
              onFocusDay={setFocusDay}
            />
          ) : (
            <p className={styles.noMap}>장소를 담으면 지도에 표시돼요.</p>
          )}
        </div>
      </div>

      <nav className={styles.tabbar} aria-label="계획 화면">
        <button type="button" aria-pressed={view === 'plan'} onClick={() => setView('plan')}>
          <CalendarDays size={18} /> 일정
        </button>
        <button type="button" aria-pressed={view === 'map'} onClick={() => setView('map')}>
          <MapIcon size={18} /> 지도
        </button>
        <button type="button" aria-haspopup="dialog" disabled={!canEdit} onClick={() => setDrawerOpen(true)}>
          <Plus size={18} /> 장소 담기
        </button>
      </nav>

      <PlacesDrawer folder={folder} open={canEdit && drawerOpen} onOpenChange={setDrawerOpen} />
    </>
  );
}
