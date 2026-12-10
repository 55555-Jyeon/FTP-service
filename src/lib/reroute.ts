import type { Folder, Itinerary } from '../types';
import { buildDayPlans } from './dayPlans';
import { buildItinerary } from './itinerary';
import { tripDayCount } from './trip';

/** 지금 장소·숙소·여행 정보로 일정을 계산한다. 장소가 없으면 null */
export function planItinerary(folder: Folder, dayCount: number, now = Date.now()): Itinerary | null {
  const { places, trip } = folder;
  if (places.length === 0) return null;
  const lodging = folder.lodging ?? undefined;
  const days = trip ? tripDayCount(trip.startDate, trip.endDate) : dayCount;
  const plans = trip && buildDayPlans(trip, places.length, lodging);
  return {
    dayCount: days,
    days: buildItinerary(places, days, lodging, plans),
    source: 'local',
    // 새 일정으로 보이게 해서 이동 시간을 다시 받는다
    createdAt: Math.max(now, (folder.itinerary?.createdAt ?? 0) + 1),
    ...(lodging ? { lodging } : {}),
  };
}

/** 일정이 있으면 다시 계산한다. 없으면 그대로 둔다 */
export const reroute = (folder: Folder): Folder =>
  folder.itinerary ? { ...folder, itinerary: planItinerary(folder, folder.itinerary.dayCount) } : folder;
