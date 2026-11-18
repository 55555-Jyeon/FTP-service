import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Check, Plus, Search } from 'lucide-react';
import { searchPlaces } from '../../lib/placeSearch';
import { usePlaceStore } from '../../store/usePlaceStore';
import type { Folder, Place } from '../../types';
import styles from './style.module.scss';

interface PlaceSearchProps {
  folder: Folder;
}

type SearchStatusType = 'idle' | 'loading' | 'done' | 'error';

export function PlaceSearch({ folder }: PlaceSearchProps) {
  const addPlaceToFolder = usePlaceStore((s) => s.addPlaceToFolder);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  const [status, setStatus] = useState<SearchStatusType>('idle');
  const abortRef = useRef<AbortController | null>(null);

  useEffect(function abortSearchOnUnmount() {
    return () => abortRef.current?.abort();
  }, []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const keyword = [query.trim(), folder.country].filter(Boolean).join(' ');
    if (!query.trim()) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setStatus('loading');
    try {
      setResults(await searchPlaces(keyword, controller.signal));
      setStatus('done');
    } catch (error) {
      if (controller.signal.aborted) return;
      console.error(error);
      setStatus('error');
    }
  };

  const savedIds = new Set(folder.places.map((p) => p.id));

  return (
    <div className={styles.wrap}>
      <form className={styles.form} onSubmit={handleSubmit}>
        <input
          placeholder="장소 이름으로 검색 (예: 도톤보리)"
          value={query}
          maxLength={80}
          aria-label="장소 검색어"
          onChange={(e) => setQuery(e.target.value)}
        />
        <button type="submit" className={styles.searchButton} disabled={!query.trim() || status === 'loading'}>
          <Search size={16} /> {status === 'loading' ? '검색 중' : '검색'}
        </button>
      </form>

      {status === 'error' && <p className={styles.message}>검색에 실패했어요. 잠시 후 다시 시도해 주세요.</p>}
      {status === 'done' && results.length === 0 && (
        <p className={styles.message}>검색 결과가 없어요. 영문·현지어 이름으로도 검색해 보세요.</p>
      )}

      {results.length > 0 && (
        <ul className={styles.results}>
          {results.map((place) => {
            const isSaved = savedIds.has(place.id);
            return (
              <li key={place.id} className={styles.result}>
                <div className={styles.info}>
                  <span className={styles.name}>
                    {place.name} <span className={styles.category}>{place.category}</span>
                  </span>
                  {place.address && <span className={styles.address}>{place.address}</span>}
                </div>
                <button
                  type="button"
                  className={styles.addButton}
                  disabled={isSaved}
                  onClick={() => addPlaceToFolder(folder.id, place)}
                >
                  {isSaved ? <Check size={16} /> : <Plus size={16} />}
                  {isSaved ? '담김' : '담기'}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p className={styles.credit}>검색 데이터 © OpenStreetMap contributors</p>
    </div>
  );
}
