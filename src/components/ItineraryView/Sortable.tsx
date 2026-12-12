import type { CSSProperties, ReactNode } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import clsx from 'clsx';
import { GripVertical } from 'lucide-react';
import styles from './style.module.scss';

interface DroppableDayProps {
  day: number;
  /** 놓는 자리에서 뺀다 */
  disabled: boolean;
  className: string;
  style: CSSProperties;
  children: ReactNode;
}

/** 일자 카드. 빈 날에도 끌어다 놓을 수 있다 */
export function DroppableDay({ day, disabled, className, style, children }: DroppableDayProps) {
  const { setNodeRef, isOver } = useDroppable({ id: `day-${day}`, data: { day }, disabled });
  return (
    <li ref={setNodeRef} className={clsx(className, { [styles.over]: isOver })} style={style}>
      {children}
    </li>
  );
}

interface SortableStopProps {
  id: string;
  name: string;
  day: number;
  index: number;
  /** 볼 수만 있으면 손잡이를 없앤다 */
  disabled: boolean;
  children: ReactNode;
}

/** 끌어서 옮길 수 있는 방문지. 손잡이를 잡아야 끌려서 스크롤과 헷갈리지 않는다 */
export function SortableStop({ id, name, day, index, disabled, children }: SortableStopProps) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging, isOver } =
    useSortable({ id, data: { day, index }, disabled });
  return (
    <li
      ref={setNodeRef}
      className={clsx(styles.stop, { [styles.dragging]: isDragging, [styles.over]: isOver && !isDragging })}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      {children}
      {!disabled && (
        <button
          type="button"
          ref={setActivatorNodeRef}
          className={styles.handle}
          {...attributes}
          {...listeners}
          aria-label={`${name} 끌어서 옮기기`}
        >
          <GripVertical size={16} />
        </button>
      )}
    </li>
  );
}
