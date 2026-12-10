import { useState } from 'react';
import clsx from 'clsx';
import { Wand2 } from 'lucide-react';
import { useDraftStore } from '../../store/useDraftStore';
import { usePlaceStore } from '../../store/usePlaceStore';
import type { Folder } from '../../types';
import { ConceptField } from '../ConceptField';
import styles from './style.module.scss';

/** 여행 컨셉 수정과 AI 초안 만들기·다시 추천 */
export function DraftPanel({ folder }: { folder: Folder }) {
  const setConcept = usePlaceStore((s) => s.setConcept);
  const job = useDraftStore((s) => s.jobs[folder.id]);
  const start = useDraftStore((s) => s.start);
  const [concept, setDraftConcept] = useState(folder.concept ?? '');
  const isLoading = job?.status === 'loading';
  const hasDraft = folder.places.some((p) => p.pinned === false);

  const handleStart = () => {
    setConcept(folder.id, concept.trim());
    void start(folder.id);
  };

  return (
    <div className={styles.wrap}>
      <ConceptField value={concept} onChange={setDraftConcept} />
      <div className={styles.row}>
        <p className={clsx(styles.status, { [styles.error]: job?.status === 'error' })} role="status">
          {job?.message ?? (hasDraft ? '꼭 가기로 정한 곳은 두고 나머지를 새로 골라요.' : '')}
        </p>
        <button type="button" className={styles.button} disabled={isLoading || !concept.trim()} onClick={handleStart}>
          <Wand2 size={16} />
          {isLoading ? '만드는 중' : hasDraft ? '장소 새로 추천' : 'AI 초안 만들기'}
        </button>
      </div>
    </div>
  );
}
