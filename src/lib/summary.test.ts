import { describe, expect, it } from 'vitest';
import { flightSummary, tripPeriod } from './summary';

const trip = { originCode: 'ICN', destinationCode: 'FUK', startDate: '2026-12-28', endDate: '2027-01-01' };

describe('flightSummary', () => {
  it('넣은 시각만 보여 준다', () => {
    expect(flightSummary({ ...trip, arrivalTime: '14:00', departureTime: '17:30' })).toBe('14:00 도착 · 17:30 출발');
    expect(flightSummary({ ...trip, departureTime: '17:30' })).toBe('17:30 출발');
  });

  it('시각이 없으면 null', () => {
    expect(flightSummary(trip)).toBeNull();
  });
});

describe('tripPeriod', () => {
  it('날짜와 박수를 짧게 쓴다', () => {
    expect(tripPeriod(trip)).toBe('12/28 ~ 01/01 · 4박 5일');
  });
});
