import type { CSSProperties } from 'react';
import clsx from 'clsx';
import { dayColor } from '../../lib/mapLayers';
import styles from './style.module.scss';

interface DayTabsProps {
  days: number[];
  /** 보고 있는 날. null이면 전체 */
  value: number | null;
  label: string;
  onChange: (day: number | null) => void;
}

/** 전체 / Day n 고르기. 일정 목록과 지도가 함께 따른다 */
export function DayTabs({ days, value, label, onChange }: DayTabsProps) {
  return (
    <div className={styles.tabs} role="radiogroup" aria-label={label}>
      <button
        type="button"
        role="radio"
        aria-checked={value === null}
        className={clsx(styles.chip, { [styles.active]: value === null })}
        onClick={() => onChange(null)}
      >
        전체
      </button>
      {days.map((day) => (
        <button
          key={day}
          type="button"
          role="radio"
          aria-checked={value === day}
          className={clsx(styles.chip, { [styles.active]: value === day })}
          style={{ '--chip-color': dayColor(day) } as CSSProperties}
          onClick={() => onChange(value === day ? null : day)}
        >
          <span className={styles.dot} />
          Day {day}
        </button>
      ))}
    </div>
  );
}
