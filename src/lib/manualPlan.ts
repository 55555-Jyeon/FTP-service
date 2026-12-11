import type { Folder, Itinerary, ItineraryDay, Place } from '../types';
import { buildDayPlans } from './dayPlans';
import { centroidOf, haversineKm } from './geo';
import { dayEnds, toItineraryDay } from './itinerary';

/** 그날의 장소를 주어진 순서 그대로 두고 시작점·끝점과 거리를 다시 계산한다 */
function buildDays(folder: Folder, old: Itinerary, routes: Place[][]): ItineraryDay[] {
  const lodging = folder.lodging ?? undefined;
  const plans = folder.trip && buildDayPlans(folder.trip, folder.places.length, lodging);
  return old.days.map((day, i) => {
    const ends = plans?.[i] ? { start: plans[i].start, end: plans[i].end } : dayEnds(undefined, lodging);
    const route = routes[i];
    return {
      ...toItineraryDay(day.day, route, ends),
      ...(folder.trip && route.length && ends.start ? { start: ends.start } : {}),
      ...(folder.trip && route.length && ends.end ? { end: ends.end } : {}),
      ...(day.theme ? { theme: day.theme } : {}),
      ...(day.tips ? { tips: day.tips } : {}),
    };
  });
}

/** 직접 정리한 일정. 순서가 바뀌었으니 받아 둔 이동 시간은 버리고 다시 받는다 */
function toManual(folder: Folder, old: Itinerary, routes: Place[][], now: number): Itinerary {
  const lodging = folder.lodging ?? undefined;
  const { travel: _travel, routePaths: _paths, lodging: _lodging, ...rest } = old;
  return {
    ...rest,
    days: buildDays(folder, old, routes),
    manual: true,
    createdAt: Math.max(now, old.createdAt + 1),
    ...(lodging ? { lodging } : {}),
  };
}

const routesOf = (itinerary: Itinerary, places: Place[]): Place[][] => {
  const byId = new Map(places.map((p) => [p.id, p]));
  return itinerary.days.map((day) => day.placeIds.flatMap((id) => byId.get(id) ?? []));
};

/** 장소를 toDay의 toIndex 자리로 옮긴다. 바뀌는 게 없으면 folder를 그대로 돌려준다 */
export function movePlace(folder: Folder, placeId: string, toDay: number, toIndex: number, now = Date.now()): Folder {
  const { itinerary } = folder;
  if (!itinerary) return folder;
  const routes = routesOf(itinerary, folder.places);
  const from = routes.findIndex((route) => route.some((p) => p.id === placeId));
  const to = itinerary.days.findIndex((day) => day.day === toDay);
  if (from < 0 || to < 0) return folder;

  const fromIndex = routes[from].findIndex((p) => p.id === placeId);
  const [place] = routes[from].splice(fromIndex, 1);
  const index = Math.max(0, Math.min(toIndex, routes[to].length));
  if (from === to && index === fromIndex) return folder;
  routes[to].splice(index, 0, place);
  return { ...folder, itinerary: toManual(folder, itinerary, routes, now) };
}

/**
 * 직접 정리한 일정을 지금 장소에 맞춘다. 순서는 두고, 없어진 곳은 지우고,
 * 새 장소는 가장 가까운 날의 끝에 붙인다.
 */
export function keepOrder(folder: Folder, now = Date.now()): Itinerary | null {
  const { itinerary, places } = folder;
  if (!itinerary || places.length === 0) return null;
  const routes = routesOf(itinerary, places);
  const placed = new Set(routes.flat().map((p) => p.id));

  for (const place of places.filter((p) => !placed.has(p.id))) {
    const distances = routes.map((route) => (route.length ? haversineKm(place, centroidOf(route)) : Infinity));
    const nearest = distances.indexOf(Math.min(...distances));
    routes[nearest].push(place);
  }
  return toManual(folder, itinerary, routes, now);
}
