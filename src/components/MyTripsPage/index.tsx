import { useAccountStore, type AccountStatusType } from '../../store/useAccountStore';
import { useState } from 'react';
import clsx from 'clsx';
import { Plus } from 'lucide-react';
import { HOME_HASH } from '../../lib/route';
import { splitTrips, toDateString } from '../../lib/trip';
import { usePlaceStore } from '../../store/usePlaceStore';
import { TripCard } from '../TripCard';
import styles from './style.module.scss';

type TabType = 'upcoming' | 'past';

const STORAGE_NOTE: Record<AccountStatusType, string> = {
  off: '여행은 지금 쓰는 이 브라우저에 저장돼요.',
  loading: '여행은 지금 쓰는 이 브라우저에 저장돼요.',
  'signed-out': '여행은 지금 쓰는 이 브라우저에 저장돼요. 로그인하면 다른 기기에서도 볼 수 있어요.',
  'signed-in': '여행은 내 계정에 저장돼요.',
};

export function MyTripsPage() {
  const accountStatus = useAccountStore((st) => st.status);
  const folders = usePlaceStore((s) => s.folders);
  const [tab, setTab] = useState<TabType>('upcoming');
  const trips = splitTrips(folders, toDateString(new Date()));
  const tabs: { value: TabType; label: string }[] = [
    { value: 'upcoming', label: `계획 중 (${trips.upcoming.length})` },
    { value: 'past', label: `지난 여행 (${trips.past.length})` },
  ];

  return (
    <div className={styles.wrap}>
      <div className={styles.head}>
        <h1>내 여행</h1>
        <a className={styles.new} href={HOME_HASH}>
          <Plus size={16} /> 새 여행
        </a>
      </div>

      <div className={styles.tabs} role="radiogroup" aria-label="여행 구분">
        {tabs.map((t) => (
          <button
            key={t.value}
            type="button"
            role="radio"
            aria-checked={tab === t.value}
            className={clsx(styles.tab, { [styles.active]: tab === t.value })}
            onClick={() => setTab(t.value)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {trips[tab].length === 0 ? (
        <p className={styles.empty}>{tab === 'upcoming' ? '계획 중인 여행이 없어요.' : '지난 여행이 아직 없어요.'}</p>
      ) : (
        <ul className={styles.list}>
          {trips[tab].map((folder) => (
            <li key={folder.id}>
              <TripCard folder={folder} showFlight />
            </li>
          ))}
        </ul>
      )}
      <p className={styles.note}>{STORAGE_NOTE[accountStatus]}</p>
    </div>
  );
}
