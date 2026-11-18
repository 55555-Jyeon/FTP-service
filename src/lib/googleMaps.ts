import type { LatLng } from './geo';

/** 구글 지도 URL에 넣을 수 있는 경유지 최대 개수 */
export const MAX_WAYPOINTS = 9;

export type TravelModeType = 'walking' | 'transit' | 'driving';

const toParam = (p: LatLng) => `${p.lat},${p.lng}`;

/**
 * 방문 순서대로 구글 지도 길찾기 URL을 만든다 (API 키 불필요).
 * 1곳이면 장소 검색 URL, 경유지가 9개를 넘으면 앞쪽 9개만 넣는다.
 */
export function buildDirectionsUrl(points: LatLng[], mode: TravelModeType = 'transit'): string | null {
  if (points.length === 0) return null;
  if (points.length === 1) {
    return `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query: toParam(points[0]) })}`;
  }

  const params = new URLSearchParams({
    api: '1',
    origin: toParam(points[0]),
    destination: toParam(points[points.length - 1]),
    travelmode: mode,
  });
  const waypoints = points.slice(1, -1).slice(0, MAX_WAYPOINTS);
  if (waypoints.length > 0) params.set('waypoints', waypoints.map(toParam).join('|'));
  return `https://www.google.com/maps/dir/?${params}`;
}
