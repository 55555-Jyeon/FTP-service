import { describe, expect, it } from 'vitest';
import { allocateCapacities, dayHours, splitTrips, toDateString, tripDayCount } from './trip';
import type { Folder, TripInfo } from '../types';

const trip = (over: Partial<TripInfo> = {}): TripInfo => ({
  originCode: 'ICN',
  destinationCode: 'NRT',
  startDate: '2027-03-14',
  endDate: '2027-03-16',
  ...over,
});

const folder = (id: string, info?: TripInfo): Folder => ({
  id,
  name: id,
  country: '',
  places: [],
  itinerary: null,
  ...(info ? { trip: info } : {}),
});

describe('tripDayCount', () => {
  it('양 끝 날을 포함해 센다', () => {
    expect(tripDayCount('2027-03-14', '2027-03-16')).toBe(3);
    expect(tripDayCount('2027-03-14', '2027-03-14')).toBe(1);
    expect(tripDayCount('2027-02-28', '2027-03-01')).toBe(2);
  });

  it('순서가 뒤집혔거나 비어 있으면 0', () => {
    expect(tripDayCount('2027-03-16', '2027-03-14')).toBe(0);
    expect(tripDayCount('', '2027-03-14')).toBe(0);
  });
});

describe('dayHours', () => {
  it('시각이 없으면 하루 12시간씩', () => {
    expect(dayHours(trip())).toEqual([12, 12, 12]);
  });

  it('첫날은 도착 1시간 30분 뒤부터, 마지막 날은 출발 3시간 전까지', () => {
    expect(dayHours(trip({ arrivalTime: '13:30', departureTime: '18:00' }))).toEqual([6, 12, 6]);
  });

  it('활동 시간이 없으면 0', () => {
    expect(dayHours(trip({ arrivalTime: '23:00', departureTime: '08:00' }))).toEqual([0, 12, 0]);
  });

  it('당일 여행은 도착과 출발을 함께 적용한다', () => {
    expect(dayHours(trip({ endDate: '2027-03-14', arrivalTime: '08:00', departureTime: '20:00' }))).toEqual([7.5]);
  });
});

describe('allocateCapacities', () => {
  it('활동 시간에 비례해 나누고 합이 장소 수와 같다', () => {
    expect(allocateCapacities([6, 12, 6], 8)).toEqual([2, 4, 2]);
    expect(allocateCapacities([12, 12, 12], 7).reduce((a, b) => a + b, 0)).toBe(7);
  });

  it('활동 시간이 0인 날에는 배정하지 않고, 장소가 적으면 긴 날부터 채운다', () => {
    expect(allocateCapacities([0, 12, 0], 5)).toEqual([0, 5, 0]);
    expect(allocateCapacities([3, 12, 12, 3], 2)).toEqual([0, 1, 1, 0]);
  });

  it('모든 날이 0이면 고르게 나눈다', () => {
    expect(allocateCapacities([0, 0], 4)).toEqual([2, 2]);
  });
});

describe('splitTrips', () => {
  it('오는 날이 지난 여행만 과거로, 계획 중은 가는 날이 빠른 순이고 날짜 없는 폴더는 뒤', () => {
    const folders = [
      folder('undated'),
      folder('later', trip({ startDate: '2027-05-01', endDate: '2027-05-03' })),
      folder('done', trip({ startDate: '2027-01-01', endDate: '2027-01-02' })),
      folder('today', trip({ startDate: '2027-03-09', endDate: '2027-03-10' })),
    ];
    const { upcoming, past } = splitTrips(folders, '2027-03-10');
    expect(upcoming.map((f) => f.id)).toEqual(['today', 'later', 'undated']);
    expect(past.map((f) => f.id)).toEqual(['done']);
  });
});

describe('toDateString', () => {
  it('현지 날짜를 YYYY-MM-DD로 만든다', () => {
    expect(toDateString(new Date(2027, 0, 5, 23, 59))).toBe('2027-01-05');
  });
});
