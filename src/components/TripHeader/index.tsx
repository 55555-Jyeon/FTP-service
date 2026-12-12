import { useState, type FormEvent } from 'react';
import { ArrowLeft, CalendarDays, Check, Pencil, Trash2, X } from 'lucide-react';
import { findAirport } from '../../lib/airports';
import { TRIPS_HASH } from '../../lib/route';
import { tripDayCount } from '../../lib/trip';
import { useCanEdit, usePlaceStore } from '../../store/usePlaceStore';
import type { Folder, TripInfo } from '../../types';
import { TripForm, type TripRangeType } from '../TripForm';
import styles from './style.module.scss';

interface TripHeaderProps {
  folder: Folder;
}

type EditingType = 'none' | 'name' | 'range';

const cityOf = (code: string) => findAirport(code)?.city ?? code;

function describeTrip(trip: TripInfo) {
  const days = tripDayCount(trip.startDate, trip.endDate);
  const route = `${cityOf(trip.originCode)} → ${cityOf(trip.destinationCode)}`;
  return `${route} · ${trip.startDate} ~ ${trip.endDate} (${days - 1}박 ${days}일)`;
}

export function TripHeader({ folder }: TripHeaderProps) {
  const renameFolder = usePlaceStore((s) => s.renameFolder);
  const removeFolder = usePlaceStore((s) => s.removeFolder);
  const setTrip = usePlaceStore((s) => s.setTrip);
  const { trip } = folder;
  const canEdit = useCanEdit(folder.id);
  // 함께 짜는 여행은 [공유]에서 나가거나 공유를 그만한다
  const shared = usePlaceStore((s) => s.sharedIds.includes(folder.id));

  const [editing, setEditing] = useState<EditingType>('none');
  const [name, setName] = useState(folder.name);

  const startRename = () => {
    setName(folder.name);
    setEditing('name');
  };

  const handleRename = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    renameFolder(folder.id, name.trim(), folder.country);
    setEditing('none');
  };

  const handleRange = (range: TripRangeType) => {
    const destination = findAirport(range.destinationCode);
    if (!destination) return;
    const previousCity = trip && cityOf(trip.destinationCode);
    // 직접 바꾼 이름은 두고, 자동으로 붙은 도시 이름만 새 도착지로 바꾼다
    setTrip(
      folder.id,
      { ...trip, ...range },
      { country: destination.country, ...(folder.name === previousCity ? { name: destination.city } : {}) },
    );
    setEditing('none');
  };

  const handleRemove = () => {
    if (window.confirm(`'${folder.name}' 여행과 저장된 장소 ${folder.places.length}곳을 삭제할까요?`)) {
      removeFolder(folder.id);
      window.location.hash = TRIPS_HASH;
    }
  };

  return (
    <div className={styles.wrap}>
      <a className={styles.back} href={TRIPS_HASH}>
        <ArrowLeft size={16} /> 내 여행
      </a>

      <div className={styles.header}>
        {canEdit && editing === 'name' ? (
          <form className={styles.rename} onSubmit={handleRename}>
            {/* 이름 변경을 누른 직후라 바로 입력할 수 있게 포커스를 옮긴다 */}
            {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
            <input autoFocus value={name} maxLength={40} aria-label="여행 이름" onChange={(e) => setName(e.target.value)} />
            <button type="submit" className={styles.iconButton} aria-label="저장" disabled={!name.trim()}>
              <Check size={18} />
            </button>
            <button type="button" className={styles.iconButton} aria-label="취소" onClick={() => setEditing('none')}>
              <X size={18} />
            </button>
          </form>
        ) : (
          <div>
            <h1>{folder.name}</h1>
            <p className={styles.sub}>{trip ? describeTrip(trip) : folder.country}</p>
          </div>
        )}
        {canEdit && (
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.iconButton}
            aria-label="구간·날짜 수정"
            title="구간·날짜 수정"
            onClick={() => setEditing('range')}
          >
            <CalendarDays size={18} />
          </button>
          <button type="button" className={styles.iconButton} aria-label="여행 이름 변경" title="이름 변경" onClick={startRename}>
            <Pencil size={18} />
          </button>
          {!shared && (
            <button type="button" className={styles.dangerButton} aria-label="여행 삭제" title="삭제" onClick={handleRemove}>
              <Trash2 size={18} />
            </button>
          )}
        </div>
        )}
      </div>

      {canEdit && editing === 'range' && (
        <div className={styles.range}>
          <TripForm initial={trip} submitLabel="저장" onSubmit={handleRange} onCancel={() => setEditing('none')} />
        </div>
      )}
      {canEdit && editing !== 'range' && !trip && (
        <button type="button" className={styles.addRange} onClick={() => setEditing('range')}>
          <CalendarDays size={16} /> 출발지·도착지·날짜 넣기
        </button>
      )}
    </div>
  );
}
