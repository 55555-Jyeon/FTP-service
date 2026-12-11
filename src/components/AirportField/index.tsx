import { Fragment, useId, useRef, useState, type KeyboardEvent } from 'react';
import clsx from 'clsx';
import { airportLabel, findAirport, regionOf, searchAirports, type RegionType } from '../../lib/airports';
import styles from './style.module.scss';

interface AirportFieldProps {
  label: string;
  /** 선택한 공항 코드. 없으면 빈 문자열 */
  value: string;
  placeholder: string;
  /** 해외·국내 전환 버튼을 두고 고른 쪽을 국가별로 묶어 보여 준다 */
  regionToggle?: boolean;
  onChange: (code: string) => void;
}

const REGION_OPTIONS: { value: RegionType; label: string }[] = [
  { value: 'abroad', label: '해외' },
  { value: 'domestic', label: '국내' },
];

const scrollIntoList = (node: HTMLElement | null) => node?.scrollIntoView({ block: 'nearest' });

/** 앱에 든 공항 목록에서 도시·국가·코드로 걸러 고른다 */
export function AirportField({ label, value, placeholder, regionToggle, onChange }: AirportFieldProps) {
  const id = useId();
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const selected = findAirport(value);
  const [region, setRegion] = useState<RegionType>(selected ? regionOf(selected) : 'abroad');
  const isOpen = query !== null;
  const options = isOpen ? searchAirports(query, regionToggle ? { region } : {}) : [];
  const isGrouped = regionToggle && !query?.trim();

  /** 지역을 바꾸면 바로 그쪽 목록을 연다 */
  const chooseRegion = (next: RegionType) => {
    setRegion(next);
    setActive(0);
    setQuery('');
    inputRef.current?.focus();
  };

  const open = () => {
    setQuery('');
    setActive(0);
  };

  const select = (code: string) => {
    onChange(code);
    setQuery(null);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen) {
      if (event.key === 'ArrowDown') open();
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (options.length ? (i + step + options.length) % options.length : 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (options[active]) select(options[active].code);
    } else if (event.key === 'Escape') {
      setQuery(null);
    }
  };

  return (
    <div className={styles.field}>
      <div className={styles.head}>
        <label htmlFor={id}>{label}</label>
        {regionToggle && (
          <div className={styles.regions} role="radiogroup" aria-label={`${label} 지역`}>
            {REGION_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={region === option.value}
                className={clsx(styles.region, { [styles.regionActive]: region === option.value })}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => chooseRegion(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        )}
      </div>
      <input
        ref={inputRef}
        id={id}
        role="combobox"
        aria-expanded={isOpen}
        aria-controls={`${id}-list`}
        autoComplete="off"
        placeholder={placeholder}
        value={query ?? (selected ? airportLabel(selected) : '')}
        onFocus={open}
        onClick={() => !isOpen && open()}
        onBlur={() => setQuery(null)}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
        }}
        onKeyDown={handleKeyDown}
      />
      {isOpen && (
        <ul id={`${id}-list`} role="listbox" className={styles.list}>
          {options.map((airport, i) => (
            <Fragment key={airport.code}>
              {isGrouped && airport.country !== options[i - 1]?.country && (
                <li role="presentation" className={styles.group}>
                  {airport.country}
                </li>
              )}
              <li role="option" aria-selected={i === active}>
                <button
                  // 방향키로 고를 때 목록 밖으로 나간 항목을 보이게 한다
                  ref={i === active ? scrollIntoList : undefined}
                  type="button"
                  tabIndex={-1}
                  className={clsx(styles.option, { [styles.active]: i === active })}
                  // 입력칸이 먼저 blur되지 않게 한다
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => select(airport.code)}
                >
                  <span>{airportLabel(airport)}</span>
                  <span className={styles.sub}>{isGrouped ? airport.name : `${airport.country} · ${airport.name}`}</span>
                </button>
              </li>
            </Fragment>
          ))}
          {options.length === 0 && <li className={styles.none}>목록에 없는 곳이에요.</li>}
        </ul>
      )}
    </div>
  );
}
