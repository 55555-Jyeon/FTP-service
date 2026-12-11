import * as Menu from '@radix-ui/react-dropdown-menu';
import { ArrowDown, ArrowUp, CalendarDays, MoveVertical } from 'lucide-react';
import styles from './style.module.scss';

interface MoveMenuProps {
  placeId: string;
  name: string;
  day: number;
  /** 그날 안에서의 자리(0부터)와 그날의 장소 수 */
  index: number;
  count: number;
  days: number[];
  onMove: (toDay: number, toIndex: number) => void;
}

/** 끌지 않고도 옮길 수 있는 메뉴: 위·아래·다른 날 */
export function MoveMenu({ placeId, name, day, index, count, days, onMove }: MoveMenuProps) {
  // 다른 날로 옮기면 버튼이 새로 그려지므로, 옮긴 장소의 버튼을 찾아 포커스를 돌려준다
  const refocus = (event: Event) => {
    event.preventDefault();
    document.querySelector<HTMLElement>(`[data-move="${CSS.escape(placeId)}"]`)?.focus();
  };

  return (
    <Menu.Root>
      <Menu.Trigger className={styles.moveButton} data-move={placeId} aria-label={`${name} 옮기기`}>
        <MoveVertical size={13} /> 옮기기
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content className={styles.menu} align="start" sideOffset={4} onCloseAutoFocus={refocus}>
          <Menu.Item className={styles.menuItem} disabled={index === 0} onSelect={() => onMove(day, index - 1)}>
            <ArrowUp size={14} /> 위로
          </Menu.Item>
          <Menu.Item className={styles.menuItem} disabled={index === count - 1} onSelect={() => onMove(day, index + 1)}>
            <ArrowDown size={14} /> 아래로
          </Menu.Item>
          {days.length > 1 && <Menu.Separator className={styles.menuLine} />}
          {days
            .filter((other) => other !== day)
            .map((other) => (
              <Menu.Item key={other} className={styles.menuItem} onSelect={() => onMove(other, Infinity)}>
                <CalendarDays size={14} /> Day {other}로
              </Menu.Item>
            ))}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
