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
  /** namedetails=1일 때 언어별 이름 (name, name:ko, name:en …) */
  namedetails?: Record<string, string> | null;
}

const HANGUL = /[가-힣]/;
const LATIN = /^[\p{Script=Latin}\p{N}\p{P}\p{Zs}&'’-]+$/u;

/**
 * 장소 이름을 고른다. 한국어 이름 → (현지 이름이 한글이면) 현지 이름 → 영어 이름 → 현지 이름 순.
 * 일본어·중국어처럼 읽기 어려운 현지 이름만 있으면 영어 이름을 먼저 쓴다.
 * 고른 이름이 현지 이름과 다르면 localName으로 함께 돌려준다 (현지 간판·주소 확인용).
 */
export function pickPlaceName(result: NominatimResult): { name?: string; localName?: string } {
  const details = result.namedetails ?? {};
  const local = (details.name ?? result.name)?.trim() || undefined;
  const korean = details['name:ko']?.trim() || undefined;
  const english = details['name:en']?.trim() || undefined;

  const readableLocal = local && (HANGUL.test(local) || LATIN.test(local)) ? local : undefined;
  const name = korean ?? readableLocal ?? english ?? local;
  return { name, ...(local && name !== local ? { localName: local } : {}) };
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
  const picked = pickPlaceName(result);
  const name = picked.name || address?.split(',')[0]?.trim();
  if (!name) return null;

  return {
    id: `osm-${result.osm_type ?? 'x'}-${result.osm_id}`,
    name,
    ...(picked.localName ? { localName: picked.localName } : {}),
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
    namedetails: '1',
    'accept-language': 'ko',
  }).toString();

  const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`검색 실패 (${res.status})`);
  const results = (await res.json()) as NominatimResult[];
  return results.map(toPlace).filter((place): place is Place => place !== null);
}
