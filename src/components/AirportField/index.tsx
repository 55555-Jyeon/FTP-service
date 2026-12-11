import { useId, useState, type KeyboardEvent } from 'react';
import clsx from 'clsx';
import { airportLabel, findAirport, searchAirports } from '../../lib/airports';
import styles from './style.module.scss';

interface AirportFieldProps {
  label: string;
  /** 선택한 공항 코드. 없으면 빈 문자열 */
  value: string;
  placeholder: string;
  /** 목록에서 해외 공항을 먼저 보여 준다 */
  abroadFirst?: boolean;
  onChange: (code: string) => void;
}

const scrollIntoList = (node: HTMLElement | null) => node?.scrollIntoView({ block: 'nearest' });

/** 앱에 든 공항 목록에서 도시·국가·코드로 걸러 고른다 */
export function AirportField({ label, value, placeholder, abroadFirst, onChange }: AirportFieldProps) {
  const id = useId();
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const isOpen = query !== null;
  const options = isOpen ? searchAirports(query, { abroadFirst }) : [];
  const selected = findAirport(value);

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
      <label htmlFor={id}>{label}</label>
      <input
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
            <li key={airport.code} role="option" aria-selected={i === active}>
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
                <span className={styles.sub}>
                  {airport.country} · {airport.name}
                </span>
              </button>
            </li>
          ))}
          {options.length === 0 && <li className={styles.none}>목록에 없는 곳이에요.</li>}
        </ul>
      )}
    </div>
  );
}
