import type { DayRoutePathType, Itinerary, Place } from '../types';

/** 일자별 색 (어두운 배경에서 구분되는 7색). 일정 카드와 지도가 같은 색을 쓴다 */
export const DAY_COLORS = ['#3b82f6', '#f97316', '#22c55e', '#e11d48', '#a855f7', '#eab308', '#14b8a6'];
/** 일정이 없을 때 장소 표시 색 */
export const UNASSIGNED_COLOR = '#94a3b8';

export const dayColor = (day: number) => DAY_COLORS[(day - 1) % DAY_COLORS.length];

export interface MapMarker {
  id: string;
  name: string;
  category: string;
  lat: number;
  lng: number;
  color: string;
  /** 일정이 있으면 일자, 없으면 null */
  day: number | null;
  /** 그날 방문 순서(1부터). 일정이 없으면 null */
  order: number | null;
}

export interface MapLine {
  day: number;
  color: string;
  points: [number, number][];
  /** true면 도로를 따라가는 경로, false면 방문 순서대로 이은 직선 */
  followsRoad: boolean;
}

export interface MapLayers {
  markers: MapMarker[];
  lines: MapLine[];
}

/**
 * 지도에 그릴 마커와 선을 만든다.
 * 일정이 있으면 일자별 색·방문 순서와 방문 순서대로 잇는 선을, 없으면 저장된 장소만 회색 마커로.
 * 일정에서 빠진 장소(있으면)는 회색 마커로 남긴다.
 * routePaths(일자 순서)에 그날 도로 경로가 있으면 직선 대신 그 경로를 쓴다.
 */
export function buildMapLayers(
  places: Place[],
  itinerary: Itinerary | null,
  routePaths?: DayRoutePathType[],
): MapLayers {
  const toMarker = (place: Place, day: number | null, order: number | null): MapMarker => ({
    id: place.id,
    name: place.name,
    category: place.category,
    lat: place.lat,
    lng: place.lng,
    color: day === null ? UNASSIGNED_COLOR : dayColor(day),
    day,
    order,
  });

  if (!itinerary) {
    return { markers: places.map((p) => toMarker(p, null, null)), lines: [] };
  }

  const byId = new Map(places.map((p) => [p.id, p]));
  const assigned = new Set<string>();
  const markers: MapMarker[] = [];
  const lines: MapLine[] = [];

  itinerary.days.forEach((day, dayIndex) => {
    const route = day.placeIds.map((id) => byId.get(id)).filter((p): p is Place => Boolean(p));
    route.forEach((place, i) => {
      assigned.add(place.id);
      markers.push(toMarker(place, day.day, i + 1));
    });
    if (route.length < 2) return;

    const roadPath = routePaths?.[dayIndex];
    lines.push({
      day: day.day,
      color: dayColor(day.day),
      points: roadPath ?? route.map((p) => [p.lat, p.lng]),
      followsRoad: Boolean(roadPath),
    });
  });

  places.filter((p) => !assigned.has(p.id)).forEach((p) => markers.push(toMarker(p, null, null)));
  return { markers, lines };
}
