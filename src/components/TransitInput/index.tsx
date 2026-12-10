import { useState } from 'react';
import clsx from 'clsx';
import { parseMinutes } from '../../lib/transit';
import { formatDuration } from '../../lib/travelTimesApi';
import styles from './style.module.scss';

interface TransitInputProps {
  /** 저장된 시간(분) */
  minutes: number | undefined;
  label: string;
  onChange: (minutes: number | null) => void;
}

/** 구간 하나의 대중교통 시간 입력. 칸을 벗어나거나 Enter를 누르면 저장한다 */
export function TransitInput({ minutes, label, onChange }: TransitInputProps) {
  const saved = minutes === undefined ? '' : formatDuration(minutes * 60);
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);

  const commit = () => {
    if (draft === null) return;
    const parsed = parseMinutes(draft);
    // 읽을 수 없는 값은 지우지 않고 남겨 둬서 고칠 수 있게 한다
    if (draft.trim() && parsed === undefined) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setDraft(null);
    onChange(parsed ?? null);
  };

  return (
    <input
      className={clsx(styles.input, { [styles.invalid]: invalid })}
      value={draft ?? saved}
      placeholder="예: 35분"
      aria-label={label}
      aria-invalid={invalid}
      title={invalid ? '35, 35분, 1시간 5분처럼 넣어 주세요' : undefined}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
      }}
    />
  );
}
