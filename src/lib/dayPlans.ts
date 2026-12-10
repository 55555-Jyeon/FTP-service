import type { Place, TripInfo } from '../types';
import { airportPlace, findAirport } from './airports';
import type { DayPlan } from './itinerary';
import { openSlots } from './slots';
import { allocateCapacities, dayHours } from './trip';

/**
 * 여행 정보로 날짜별 시작점·끝점·장소 수를 만든다.
 * 첫날은 도착 공항에서, 마지막 날은 출발 공항에서 끝나고 나머지는 숙소를 오간다.
 */
export function buildDayPlans(trip: TripInfo, placeCount: number, lodging?: Place): DayPlan[] | undefined {
  const found = findAirport(trip.destinationCode);
  const capacities = allocateCapacities(dayHours(trip), placeCount);
  if (!found || capacities.length === 0) return undefined;
  const airport = airportPlace(found);
  return capacities.map((capacity, i) => ({
    capacity,
    slots: openSlots(trip, i, capacities.length),
    start: i === 0 ? airport : lodging,
    end: i === capacities.length - 1 ? airport : lodging,
  }));
}
