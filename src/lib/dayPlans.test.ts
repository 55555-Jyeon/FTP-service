import { describe, expect, it } from 'vitest';
import { buildDayPlans } from './dayPlans';
import type { Place, TripInfo } from '../types';

const hotel: Place = { id: 'h', name: '호텔', category: '숙소', lat: 35.7, lng: 139.7 };
const trip: TripInfo = {
  originCode: 'ICN',
  destinationCode: 'NRT',
  startDate: '2027-03-14',
  endDate: '2027-03-16',
  arrivalTime: '13:30',
  departureTime: '18:00',
};

describe('buildDayPlans', () => {
  it('첫날과 마지막 날은 공항, 사이는 숙소이고 활동 시간에 비례한다', () => {
    const plans = buildDayPlans(trip, 8, hotel)!;
    expect(plans.map((p) => [p.start?.id, p.end?.id, p.capacity])).toEqual([
      ['airport-NRT', 'h', 2],
      ['h', 'h', 4],
      ['h', 'airport-NRT', 2],
    ]);
  });

  it('당일 여행은 공항에서 공항까지', () => {
    const [plan] = buildDayPlans({ ...trip, endDate: trip.startDate }, 3)!;
    expect([plan.start?.id, plan.end?.id, plan.capacity]).toEqual(['airport-NRT', 'airport-NRT', 3]);
  });

  it('모르는 공항이면 없음', () => {
    expect(buildDayPlans({ ...trip, destinationCode: 'XXX' }, 3)).toBeUndefined();
  });
});
