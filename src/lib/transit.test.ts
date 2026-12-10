import { describe, expect, it } from 'vitest';
import { formatDuration } from './travelTimesApi';
import { parseMinutes, sumTransit, transitKey } from './transit';

describe('parseMinutes', () => {
  it.each([
    ['35', 35],
    ['35분', 35],
    [' 1시간 5분 ', 65],
    ['2시간', 120],
    ['1h 5m', 65],
    ['45 min', 45],
    ['1:05', 65],
  ])('%s → %i분', (text, minutes) => {
    expect(parseMinutes(text)).toBe(minutes);
  });

  it.each(['', '0', '약 30분', '1시간 반', '-5', '2000', '1:75'])('읽을 수 없으면 undefined: "%s"', (text) => {
    expect(parseMinutes(text)).toBeUndefined();
  });

  it('화면에 보여 주는 형식을 다시 읽을 수 있다', () => {
    for (const minutes of [1, 59, 60, 61, 200]) expect(parseMinutes(formatDuration(minutes * 60))).toBe(minutes);
  });
});

describe('transitKey / sumTransit', () => {
  it('방향이 바뀌어도 같은 두 장소면 같은 키', () => {
    expect(transitKey('b', 'a')).toBe(transitKey('a', 'b'));
  });

  it('넣은 구간만 더하고 빈 구간 수를 센다', () => {
    const saved = { [transitKey('a', 'b')]: 20, [transitKey('c', 'd')]: 99 };
    expect(sumTransit(['a', 'b', 'c'], saved)).toEqual({ minutes: 20, entered: 1, missing: 1 });
    expect(sumTransit(['a'], undefined)).toEqual({ minutes: 0, entered: 0, missing: 0 });
  });
});
