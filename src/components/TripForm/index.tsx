import { useState, type FormEvent } from 'react';
import { MAX_TRIP_DAYS, tripDayCount } from '../../lib/trip';
import type { TripInfo } from '../../types';
import { AirportField } from '../AirportField';
import { ConceptField } from '../ConceptField';
import styles from './style.module.scss';

export type TripRangeType = Pick<TripInfo, 'originCode' | 'destinationCode' | 'startDate' | 'endDate'>;

interface TripFormProps {
  initial?: TripRangeType;
  submitLabel: string;
  /** 있으면 여행 컨셉 칸을 보여 주고, 컨셉을 적었을 때 버튼 문구를 이걸로 바꾼다 */
  draftLabel?: string;
  onSubmit: (range: TripRangeType, concept: string) => void;
  onCancel?: () => void;
}

const EMPTY: TripRangeType = { originCode: 'ICN', destinationCode: '', startDate: '', endDate: '' };

/** 출발지·도착지·여행 기간 입력 */
export function TripForm({ initial = EMPTY, submitLabel, draftLabel, onSubmit, onCancel }: TripFormProps) {
  const [concept, setConcept] = useState('');
  const [range, setRange] = useState<TripRangeType>({
    originCode: initial.originCode,
    destinationCode: initial.destinationCode,
    startDate: initial.startDate,
    endDate: initial.endDate,
  });
  const set = (patch: Partial<TripRangeType>) => setRange((prev) => ({ ...prev, ...patch }));

  const { originCode, destinationCode, startDate, endDate } = range;
  const dayCount = tripDayCount(startDate, endDate);

  const findProblem = () => {
    if (originCode && originCode === destinationCode) return '출발지와 도착지가 같아요.';
    if (startDate && endDate && dayCount === 0) return '오는 날은 가는 날과 같거나 뒤여야 해요.';
    if (dayCount > MAX_TRIP_DAYS) return `여행 기간은 최대 ${MAX_TRIP_DAYS}일까지 넣을 수 있어요.`;
    return null;
  };
  const problem = findProblem();
  const canSubmit = Boolean(originCode && destinationCode && dayCount) && !problem;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (canSubmit) onSubmit(range, concept.trim());
  };

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      <div className={styles.row}>
        <AirportField
          label="출발지"
          placeholder="도시·공항 검색"
          value={originCode}
          onChange={(code) => set({ originCode: code })}
        />
        <AirportField
          regionToggle
          label="도착지"
          placeholder="도시·공항 검색"
          value={destinationCode}
          onChange={(code) => set({ destinationCode: code })}
        />
      </div>
      <div className={styles.row}>
        <label className={styles.date}>
          <span>가는 날 (현지 도착)</span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              const next = e.target.value;
              set({ startDate: next, ...(endDate && endDate < next ? { endDate: next } : {}) });
            }}
          />
        </label>
        <label className={styles.date}>
          <span>오는 날 (현지 출발)</span>
          <input type="date" value={endDate} min={startDate || undefined} onChange={(e) => set({ endDate: e.target.value })} />
        </label>
      </div>

      {draftLabel && <ConceptField value={concept} onChange={setConcept} />}

      <div className={styles.footer}>
        <p className={styles.hint}>{problem ?? (dayCount ? `${dayCount - 1}박 ${dayCount}일` : '')}</p>
        {onCancel && (
          <button type="button" className={styles.cancel} onClick={onCancel}>
            취소
          </button>
        )}
        <button type="submit" className={styles.submit} disabled={!canSubmit}>
          {draftLabel && concept.trim() ? draftLabel : submitLabel}
        </button>
      </div>
    </form>
  );
}
