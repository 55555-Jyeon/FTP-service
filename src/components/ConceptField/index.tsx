import { useId } from 'react';
import styles from './style.module.scss';

interface ConceptFieldProps {
  value: string;
  onChange: (value: string) => void;
}

export function ConceptField({ value, onChange }: ConceptFieldProps) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id}>여행 컨셉 (선택)</label>
      <textarea
        id={id}
        rows={2}
        maxLength={200}
        placeholder="예: 먹방 위주로 느긋하게, 야경 좋아해요"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <p>입력한 내용은 AI 추천을 위해 Google에 전달돼요(무료 등급).</p>
    </div>
  );
}
