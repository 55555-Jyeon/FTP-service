import { requestTravelTimes, type TravelTimesResultType } from './travelTimesApi';
import type { TravelModeType } from './googleMaps';
import type { DayRoutePathType, Place, RoutedModeType } from '../types';

export const isAirport = (place: Place | undefined) => place?.category === '공항';

/** 공항을 오가는 길은 걸을 수 없는 거리라, 도보를 골라도 그 구간은 차량으로 본다 */
export const legMode = (mode: TravelModeType, from: Place, to: Place): TravelModeType =>
  mode === 'walking' && (isAirport(from) || isAirport(to)) ? 'driving' : mode;

/** 그날 좌표 목록의 처음·끝이 공항인지 */
export interface AirportEnds {
  start?: boolean;
  end?: boolean;
}

type CoordinatesType = [number, number][];

/** 도로 경로 이어 붙이기. 좌표가 2개 미만이라 길이 없는 조각은 건너뛰고, 필요한 조각을 못 받았으면 null */
function joinPaths(pieces: { points: number; path: DayRoutePathType }[]): DayRoutePathType {
  const needed = pieces.filter((p) => p.points >= 2);
  if (needed.length === 0 || needed.some((p) => !p.path)) return null;
  return needed.flatMap((p) => p.path!);
}

/**
 * 일자별 이동 시간을 받는다. 도보에서 공항 구간이 있으면
 * 나머지는 도보로, 공항 구간만 차량으로 받아 방문 순서대로 이어 붙인다.
 */
export async function requestDayTravel(
  mode: RoutedModeType,
  dayCoordinates: CoordinatesType[],
  ends: AirportEnds[],
  signal?: AbortSignal,
): Promise<TravelTimesResultType> {
  const days = dayCoordinates.map((points, i) => {
    const split = mode === 'walking' && points.length >= 2;
    const start = split && ends[i]?.start ? points.slice(0, 2) : null;
    const end = split && ends[i]?.end ? points.slice(-2) : null;
    const main = points.slice(start ? 1 : 0, end ? -1 : undefined);
    return { start, main, end };
  });
  const airportSegments = days.flatMap((d) => [d.start, d.end]).filter((s): s is CoordinatesType => Boolean(s));
  if (airportSegments.length === 0) return requestTravelTimes(mode, dayCoordinates, signal);

  const [walking, driving] = await Promise.all([
    requestTravelTimes(
      mode,
      days.map((d) => d.main),
      signal,
    ),
    requestTravelTimes('driving', airportSegments, signal),
  ]);
  if (walking.status !== 'ok') return walking;
  if (driving.status !== 'ok') return driving;

  let next = 0;
  const takeSegment = (segment: CoordinatesType | null) => {
    if (!segment) return { points: 0, legs: [], path: null };
    const i = next++;
    return { points: segment.length, legs: driving.days[i], path: driving.paths[i] };
  };

  const merged = days.map((day, i) => {
    const start = takeSegment(day.start);
    const main = { points: day.main.length, legs: walking.days[i], path: walking.paths[i] };
    const end = takeSegment(day.end);
    const pieces = [start, main, end];
    return {
      legs: pieces.some((p) => !p.legs) ? null : pieces.flatMap((p) => p.legs!),
      path: joinPaths(pieces),
    };
  });
  return { status: 'ok', days: merged.map((d) => d.legs), paths: merged.map((d) => d.path) };
}
