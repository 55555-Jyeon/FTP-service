import { dayEnds } from './itinerary';
import type { DayRoutePathType, DayTravelType, ItineraryDay, Place, RoutedModeType, TravelLeg } from '../types';

export type TravelTimesResultType =
  | { status: 'ok'; days: DayTravelType[]; paths: DayRoutePathType[] }
  | { status: 'not-configured' }
  | { status: 'rate-limited' }
  | { status: 'error' };

/**
 * 일자별 방문 순서대로 [경도, 위도] 좌표 목록을 만든다 (ORS 좌표 순서).
 * 그날 시작점·끝점(공항·숙소)이 있으면 앞뒤에 붙인다.
 */
export function toDayCoordinates(days: ItineraryDay[], places: Place[], lodging?: Place): [number, number][][] {
  const byId = new Map(places.map((p) => [p.id, p]));
  const toLngLat = (p: Place) => [p.lng, p.lat] as [number, number];
  return days.map((day) => {
    const stops = day.placeIds
      .map((id) => byId.get(id))
      .filter((p): p is Place => Boolean(p))
      .map(toLngLat);
    if (stops.length === 0) return stops;
    const { start, end } = dayEnds(day, lodging);
    return [...(start ? [toLngLat(start)] : []), ...stops, ...(end ? [toLngLat(end)] : [])];
  });
}

const isLeg = (value: unknown): value is TravelLeg =>
  !!value &&
  typeof value === 'object' &&
  Number.isFinite((value as TravelLeg).durationSec) &&
  Number.isFinite((value as TravelLeg).distanceM);

/**
 * 서버 응답 검증. 일수가 다르면 null.
 * 날마다 구간 수가 (장소 수 - 1)과 맞지 않거나 형식이 틀리면 그날만 null로 둔다.
 */
export function parseTravelDays(raw: unknown, dayCoordinates: [number, number][][]): DayTravelType[] | null {
  const days = (raw as { days?: unknown })?.days;
  if (!Array.isArray(days) || days.length !== dayCoordinates.length) return null;
  return days.map((legs, i) => {
    const expected = Math.max(dayCoordinates[i].length - 1, 0);
    return Array.isArray(legs) && legs.length === expected && legs.every(isLeg) ? legs : null;
  });
}

const isLatLng = (value: unknown): value is [number, number] =>
  Array.isArray(value) &&
  value.length === 2 &&
  Number.isFinite(value[0]) &&
  Number.isFinite(value[1]) &&
  Math.abs(value[0]) <= 90 &&
  Math.abs(value[1]) <= 180;

/**
 * 도로 경로 선 검증. 경로는 보조 정보라 형식이 틀려도 실패로 보지 않고 그날(또는 전체)을 null로 둔다.
 * 이 경우 지도는 방문 순서대로 이은 직선을 그린다.
 */
export function parseRoutePaths(raw: unknown, dayCount: number): DayRoutePathType[] {
  const paths = (raw as { paths?: unknown })?.paths;
  if (!Array.isArray(paths) || paths.length !== dayCount) return Array.from({ length: dayCount }, () => null);
  return paths.map((path) => (Array.isArray(path) && path.length >= 2 && path.every(isLatLng) ? path : null));
}

export async function requestTravelTimes(
  mode: RoutedModeType,
  dayCoordinates: [number, number][][],
  signal?: AbortSignal,
): Promise<TravelTimesResultType> {
  try {
    const res = await fetch('/api/travel-times', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode, days: dayCoordinates }),
      signal,
    });
    if (res.status === 501) return { status: 'not-configured' };
    if (res.status === 429) return { status: 'rate-limited' };
    if (!res.ok) return { status: 'error' };
    const json: unknown = await res.json();
    const days = parseTravelDays(json, dayCoordinates);
    return days ? { status: 'ok', days, paths: parseRoutePaths(json, dayCoordinates.length) } : { status: 'error' };
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    return { status: 'error' };
  }
}

/** 초 → "12분", "1시간 5분" */
export function formatDuration(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes}분`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}시간 ${rest}분` : `${hours}시간`;
}

/** km → "850m", "1.2km" */
export function formatKm(km: number): string {
  return km < 1 ? `${Math.round(km * 1000)}m` : `${km.toFixed(1)}km`;
}
