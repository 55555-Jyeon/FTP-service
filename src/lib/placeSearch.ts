import type { Place } from '../types';

/** OpenStreetMap Nominatim 검색 결과 중 사용하는 필드 */
export interface NominatimResult {
  osm_type?: string;
  osm_id?: number | string;
  name?: string;
  display_name?: string;
  lat?: string;
  lon?: string;
  category?: string;
  type?: string;
}

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';
/** Nominatim 이용 정책: 초당 1회 이하 */
const MIN_INTERVAL_MS = 1100;

const CATEGORY_BY_TYPE: Record<string, string> = {
  restaurant: '음식점',
  fast_food: '음식점',
  food_court: '음식점',
  cafe: '카페',
  bar: '술집',
  pub: '술집',
  museum: '박물관',
  gallery: '미술관',
  viewpoint: '전망대',
  attraction: '관광지',
  theme_park: '관광지',
  zoo: '관광지',
  aquarium: '관광지',
  hotel: '숙소',
  hostel: '숙소',
  guest_house: '숙소',
  park: '공원',
  garden: '공원',
  place_of_worship: '종교시설',
  station: '교통',
  aerodrome: '교통',
};

const CATEGORY_BY_CLASS: Record<string, string> = {
  shop: '쇼핑',
  tourism: '관광지',
  historic: '관광지',
  leisure: '여가',
  railway: '교통',
  aeroway: '교통',
  amenity: '편의시설',
};

export function toCategoryLabel(osmClass?: string, osmType?: string): string {
  return (osmType && CATEGORY_BY_TYPE[osmType]) || (osmClass && CATEGORY_BY_CLASS[osmClass]) || '기타';
}

/** 좌표가 없거나 잘못된 결과는 null */
export function toPlace(result: NominatimResult): Place | null {
  const lat = Number(result.lat);
  const lng = Number(result.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || result.osm_id === undefined) return null;

  const address = result.display_name?.trim();
  const name = result.name?.trim() || address?.split(',')[0]?.trim();
  if (!name) return null;

  return {
    id: `osm-${result.osm_type ?? 'x'}-${result.osm_id}`,
    name,
    category: toCategoryLabel(result.category, result.type),
    lat,
    lng,
    ...(address ? { address } : {}),
  };
}

let lastRequestAt = 0;

/** 장소 검색. 정책상 자동완성용이 아니라 사용자가 검색을 눌렀을 때만 호출한다 */
export async function searchPlaces(query: string, signal?: AbortSignal): Promise<Place[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const wait = lastRequestAt + MIN_INTERVAL_MS - Date.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastRequestAt = Date.now();

  const url = new URL(NOMINATIM_URL);
  url.search = new URLSearchParams({
    q: trimmed,
    format: 'jsonv2',
    limit: '6',
    'accept-language': 'ko',
  }).toString();

  const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`검색 실패 (${res.status})`);
  const results = (await res.json()) as NominatimResult[];
  return results.map(toPlace).filter((place): place is Place => place !== null);
}
