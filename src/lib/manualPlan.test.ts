import { describe, expect, it } from 'vitest';
import type { Folder, Place, TripInfo } from '../types';
import { keepOrder, movePlace } from './manualPlan';

const spot = (id: string, lat: number): Place => ({ id, name: id, category: '관광지', lat, lng: 139.7 });
const places = [spot('a', 35.6), spot('b', 35.61), spot('c', 35.8), spot('d', 35.81)];
const folder: Folder = {
  id: 'f',
  name: '도쿄',
  country: '일본',
  places,
  itinerary: {
    dayCount: 3,
    source: 'local',
    createdAt: 100,
    travel: { walking: [null, null, null] },
    days: [
      { day: 1, placeIds: ['a', 'b'], legKm: [1.11], totalKm: 1.11, theme: '시내' },
      { day: 2, placeIds: ['c', 'd'], legKm: [1.11], totalKm: 1.11 },
      { day: 3, placeIds: [], legKm: [], totalKm: 0 },
    ],
  },
};
const ids = (f: Folder) => f.itinerary!.days.map((d) => d.placeIds);

describe('movePlace', () => {
  it('같은 날 안에서 순서를 바꾼다', () => {
    expect(ids(movePlace(folder, 'a', 1, 1))).toEqual([['b', 'a'], ['c', 'd'], []]);
  });

  it('다른 날의 원하는 자리나 빈 날로 옮기고, 거리를 다시 계산한다', () => {
    const moved = movePlace(folder, 'a', 2, 1);
    expect(ids(moved)).toEqual([['b'], ['c', 'a', 'd'], []]);
    expect(moved.itinerary!.days[1].legKm).toHaveLength(2);
    expect(ids(movePlace(folder, 'a', 3, 99))).toEqual([['b'], ['c', 'd'], ['a']]);
  });

  it('옮긴 일정은 직접 정리한 것으로 표시하고, 받아 둔 이동 시간은 버린다', () => {
    const { itinerary } = movePlace(folder, 'a', 1, 1, 50);
    expect(itinerary).toMatchObject({ manual: true, createdAt: 101 });
    expect(itinerary!.travel).toBeUndefined();
    expect(itinerary!.days[0].theme).toBe('시내');
  });

  it('바뀌는 게 없으면 그대로 돌려준다', () => {
    expect(movePlace(folder, 'a', 1, 0)).toBe(folder);
    expect(movePlace(folder, 'a', 9, 0)).toBe(folder);
    expect(movePlace(folder, 'none', 1, 0)).toBe(folder);
  });

  it('여행 정보가 있으면 빈 날로 옮겨도 그날의 시작점·끝점이 붙는다', () => {
    const trip: TripInfo = { originCode: 'ICN', destinationCode: 'NRT', startDate: '2027-03-14', endDate: '2027-03-16' };
    const hotel = spot('h', 35.7);
    const moved = movePlace({ ...folder, trip, lodging: hotel }, 'a', 3, 0);
    const [, , last] = moved.itinerary!.days;
    expect(last.start?.id).toBe('h');
    expect(last.end?.category).toBe('공항');
  });
});

describe('keepOrder', () => {
  const manual = movePlace(folder, 'a', 1, 1); // [b, a] [c, d] []

  it('뺀 곳은 사라지고 남은 순서는 그대로', () => {
    const next = keepOrder({ ...manual, places: places.filter((p) => p.id !== 'c') });
    expect(next!.days.map((d) => d.placeIds)).toEqual([['b', 'a'], ['d'], []]);
  });

  it('새로 담은 곳은 가장 가까운 날의 끝에 붙인다', () => {
    const next = keepOrder({ ...manual, places: [...places, spot('e', 35.79)] });
    expect(next!.days.map((d) => d.placeIds)).toEqual([['b', 'a'], ['c', 'd', 'e'], []]);
    expect(next!.manual).toBe(true);
    expect(next!.createdAt).toBeGreaterThan(manual.itinerary!.createdAt);
  });

  it('장소가 하나도 없으면 일정도 없다', () => {
    expect(keepOrder({ ...manual, places: [] })).toBeNull();
  });
});
