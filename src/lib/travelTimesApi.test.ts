import { describe, expect, it } from 'vitest';
import {
  formatDuration,
  formatKm,
  parseRoutePaths,
  parseTravelDays,
  toDayCoordinates,
} from './travelTimesApi';
import type { ItineraryDay, Place } from '../types';

const places: Place[] = [
  { id: 'a', name: 'A', category: '', lat: 35.1, lng: 139.1 },
  { id: 'b', name: 'B', category: '', lat: 35.2, lng: 139.2 },
  { id: 'c', name: 'C', category: '', lat: 35.3, lng: 139.3 },
];
const days: ItineraryDay[] = [
  { day: 1, placeIds: ['b', 'a'], legKm: [1], totalKm: 1 },
  { day: 2, placeIds: ['c'], legKm: [], totalKm: 0 },
];
const coords = toDayCoordinates(days, places);
const leg = { durationSec: 600, distanceM: 800 };

describe('toDayCoordinates', () => {
  it('방문 순서대로 [경도, 위도]를 만든다', () => {
    expect(coords).toEqual([
      [
        [139.2, 35.2],
        [139.1, 35.1],
      ],
      [[139.3, 35.3]],
    ]);
  });
});

describe('숙소 구간', () => {
  const hotel: Place = { id: 'h', name: 'H', category: '숙소', lat: 35.0, lng: 139.0 };

  it('숙소가 있으면 하루 좌표 앞뒤에 숙소를 붙인다', () => {
    expect(toDayCoordinates(days, places, hotel)).toEqual([
      [
        [139.0, 35.0],
        [139.2, 35.2],
        [139.1, 35.1],
        [139.0, 35.0],
      ],
      [
        [139.0, 35.0],
        [139.3, 35.3],
        [139.0, 35.0],
      ],
    ]);
  });

  it('숙소 왕복이면 받아 올 구간 수가 장소 수 + 1이 된다', () => {
    const coordsWithLodging = toDayCoordinates(days, places, hotel);
    const legs = (n: number) => Array.from({ length: n }, () => ({ durationSec: 1, distanceM: 1 }));
    expect(parseTravelDays({ days: [legs(3), legs(2)] }, coordsWithLodging)).toEqual([legs(3), legs(2)]);
  });
});

describe('parseTravelDays', () => {
  it('정상 응답을 그대로 돌려준다', () => {
    expect(parseTravelDays({ days: [[leg], []] }, coords)).toEqual([[leg], []]);
  });

  it('일수가 다르거나 형식이 틀리면 null', () => {
    expect(parseTravelDays({ days: [[leg]] }, coords)).toBeNull();
    expect(parseTravelDays(null, coords)).toBeNull();
  });

  it('구간 수가 안 맞거나 값이 이상한 날만 null', () => {
    expect(parseTravelDays({ days: [[leg, leg], []] }, coords)).toEqual([null, []]);
    expect(parseTravelDays({ days: [[{ durationSec: 'x', distanceM: 1 }], null] }, coords)).toEqual([null, null]);
  });
});

describe('parseRoutePaths', () => {
  const path = [
    [35.1, 139.1],
    [35.2, 139.2],
  ];

  it('정상 경로를 그대로, 점이 2개 미만이거나 좌표가 틀린 날은 null', () => {
    expect(parseRoutePaths({ paths: [path, [[35.1, 139.1]]] }, 2)).toEqual([path, null]);
    expect(parseRoutePaths({ paths: [[[999, 139], [35, 139]], null] }, 2)).toEqual([null, null]);
  });

  it('paths가 없거나 일수가 다르면(이전 서버 응답) 모두 null', () => {
    expect(parseRoutePaths({ days: [] }, 2)).toEqual([null, null]);
    expect(parseRoutePaths({ paths: [path] }, 2)).toEqual([null, null]);
  });
});

describe('formatDuration / formatKm', () => {
  it('분·시간 단위로 표시한다', () => {
    expect(formatDuration(20)).toBe('1분');
    expect(formatDuration(720)).toBe('12분');
    expect(formatDuration(3600)).toBe('1시간');
    expect(formatDuration(3900)).toBe('1시간 5분');
  });

  it('1km 미만은 m로 표시한다', () => {
    expect(formatKm(0.85)).toBe('850m');
    expect(formatKm(1.24)).toBe('1.2km');
  });
});
