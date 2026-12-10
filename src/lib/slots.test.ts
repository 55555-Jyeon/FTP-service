import { describe, expect, it } from 'vitest';
import { buildItinerary, orderRoute } from './itinerary';
import { balanceSlots, openSlots, parseSlot, type SlotType } from './slots';

const at = (id: string, lng: number, slot?: SlotType) => ({ id, lat: 35, lng, ...(slot ? { slot } : {}) });
const ids = (list: { id: string }[]) => list.map((p) => p.id);

describe('parseSlot', () => {
  it('아는 시간대만 인정한다', () => {
    expect(parseSlot('night')).toBe('night');
    expect(parseSlot('any')).toBeUndefined();
    expect(parseSlot(3)).toBeUndefined();
  });
});

describe('openSlots', () => {
  const trip = { originCode: 'ICN', destinationCode: 'HND', startDate: '2027-03-14', endDate: '2027-03-16' };

  it('늦게 도착한 첫날엔 점심이, 일찍 떠나는 마지막 날엔 저녁·야경이 없다', () => {
    const late = { ...trip, arrivalTime: '14:00', departureTime: '17:00' };
    expect(openSlots(late, 0, 3)).toEqual(['afternoon', 'dinner', 'night']);
    expect(openSlots(late, 1, 3)).toEqual(['morning', 'lunch', 'afternoon', 'dinner', 'night']);
    expect(openSlots(late, 2, 3)).toEqual(['morning', 'lunch', 'afternoon']);
  });
});

describe('orderRoute (시간대)', () => {
  it('거리가 멀어져도 점심 → 저녁 → 야경 순서를 지킨다', () => {
    const route = orderRoute([at('view', 139.0, 'night'), at('dinner', 139.1, 'dinner'), at('lunch', 139.3, 'lunch')]);
    expect(ids(route)).toEqual(['lunch', 'dinner', 'view']);
  });

  it('점심과 저녁 사이에 다른 곳을 끼운다', () => {
    const route = orderRoute([at('lunch', 139.0, 'lunch'), at('dinner', 139.01, 'dinner'), at('park', 139.02)]);
    expect(ids(route)).toEqual(['lunch', 'park', 'dinner']);
  });
});

describe('balanceSlots', () => {
  it('한 날에 몰린 식사를 다른 날과 맞바꿔 날마다 하나씩 둔다', () => {
    const groups = [
      [at('a', 139.0, 'lunch'), at('b', 139.0, 'lunch')],
      [at('c', 139.5), at('d', 139.5)],
    ];
    const result = balanceSlots(groups, []);
    expect(result.map((g) => g.filter((p) => p.slot === 'lunch').length)).toEqual([1, 1]);
    expect(result.map((g) => g.length)).toEqual([2, 2]);
  });

  it('그 시간대가 없는 날에서는 빼고, 바꿀 곳이 없으면 그대로 둔다', () => {
    const night = at('n', 139.0, 'night');
    const moved = balanceSlots([[night], [at('x', 139.1)]], [['night'], []].reverse() as SlotType[][]);
    expect(ids(moved[1])).toEqual(['n']);
    expect(balanceSlots([[night]], [[]])).toEqual([[night]]);
  });
});

describe('buildItinerary (시간대)', () => {
  it('가까이 붙은 점심들도 날마다 나눈다', () => {
    const places = [at('l1', 139.0, 'lunch'), at('l2', 139.001, 'lunch'), at('p1', 139.8), at('p2', 139.801)];
    const days = buildItinerary(places, 2, undefined, [{ capacity: 2 }, { capacity: 2 }]);
    for (const day of days) expect(day.placeIds.filter((id) => id.startsWith('l'))).toHaveLength(1);
  });
});
