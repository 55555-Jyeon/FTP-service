import { describe, expect, it } from 'vitest';
import { buildMapLayers, dayColor, DAY_COLORS, LODGING_COLOR, UNASSIGNED_COLOR } from './mapLayers';
import type { Itinerary, Place } from '../types';

const place = (id: string, lat: number): Place => ({ id, name: id, category: '기타', lat, lng: 139 });
const places = [place('a', 35.1), place('b', 35.2), place('c', 35.3), place('d', 35.4)];

const itinerary: Itinerary = {
  dayCount: 2,
  source: 'local',
  createdAt: 1,
  days: [
    { day: 1, placeIds: ['b', 'a'], legKm: [1], totalKm: 1 },
    { day: 2, placeIds: ['c'], legKm: [], totalKm: 0 },
  ],
};

describe('dayColor', () => {
  it('일자 순서대로 색을 쓰고 7일을 넘으면 처음부터 반복한다', () => {
    expect(dayColor(1)).toBe(DAY_COLORS[0]);
    expect(dayColor(8)).toBe(DAY_COLORS[0]);
  });
});

describe('buildMapLayers', () => {
  it('일정이 없으면 모든 장소를 회색 마커로, 선은 없음', () => {
    const { markers, lines } = buildMapLayers(places, null);
    expect(markers).toHaveLength(4);
    expect(markers.every((m) => m.color === UNASSIGNED_COLOR && m.day === null && m.order === null)).toBe(true);
    expect(lines).toEqual([]);
  });

  it('일정이 있으면 일자 색·방문 순서를 붙이고 2곳 이상인 날만 선을 긋는다', () => {
    const { markers, lines } = buildMapLayers(places, itinerary);
    expect(markers.map((m) => [m.id, m.day, m.order])).toEqual([
      ['b', 1, 1],
      ['a', 1, 2],
      ['c', 2, 1],
      ['d', null, null],
    ]);
    expect(markers[0].color).toBe(dayColor(1));
    expect(markers[3].color).toBe(UNASSIGNED_COLOR);
    expect(lines).toEqual([
      {
        day: 1,
        color: dayColor(1),
        points: [
          [35.2, 139],
          [35.1, 139],
        ],
        followsRoad: false,
      },
    ]);
  });

  it('그날 도로 경로가 있으면 직선 대신 경로를 쓰고, 없는 날은 직선', () => {
    const road: [number, number][] = [
      [35.2, 139],
      [35.15, 139.01],
      [35.1, 139],
    ];
    expect(buildMapLayers(places, itinerary, [road, null]).lines[0]).toMatchObject({
      points: road,
      followsRoad: true,
    });
    expect(buildMapLayers(places, itinerary, [null, null]).lines[0].followsRoad).toBe(false);
  });

  it('숙소가 있으면 숙소 마커를 맨 앞에 넣는다 (일정이 없어도)', () => {
    const hotel = place('h', 35.0);
    const { markers } = buildMapLayers(places, null, undefined, hotel);
    expect(markers[0]).toMatchObject({ id: 'h', kind: 'lodging', color: LODGING_COLOR, day: null, order: null });
    expect(markers.slice(1).every((m) => m.kind === 'place')).toBe(true);
  });

  it('숙소 왕복 일정의 직선은 숙소에서 시작해 숙소로 끝나고, 1곳뿐인 날도 선을 긋는다', () => {
    const hotel = place('h', 35.0);
    const { lines } = buildMapLayers(places, { ...itinerary, lodging: hotel }, undefined, hotel);
    expect(lines.map((l) => l.points)).toEqual([
      [
        [35.0, 139],
        [35.2, 139],
        [35.1, 139],
        [35.0, 139],
      ],
      [
        [35.0, 139],
        [35.3, 139],
        [35.0, 139],
      ],
    ]);
  });

  it('일정에 있지만 지워진 장소는 건너뛴다', () => {
    const { markers } = buildMapLayers([place('a', 35.1)], itinerary);
    expect(markers.map((m) => m.id)).toEqual(['a']);
  });
});
