import type { Place, TripInfo } from '../types';
import { haversineKm, type LatLng } from './geo';
import { searchPlaces } from './placeSearch';
import { parseSlot, type SlotType } from './slots';
import { dayHours } from './trip';

export const SPARE_COUNT = 6;
const MAX_SUGGESTIONS = 40;
const MAX_PER_DAY = 4;
const HOURS_PER_PLACE = 3;
/** 도착 공항에서 이보다 먼 검색 결과는 같은 이름의 다른 곳으로 본다 */
const MAX_DISTANCE_KM = 100;

export interface Suggestion {
  name: string;
  localName: string;
  category: string;
  reason: string;
  slot?: SlotType;
  spare: boolean;
}

export interface DraftRequest {
  city: string;
  country: string;
  days: number;
  concept: string;
  count: number;
  spareCount: number;
  pinned: string[];
  excluded: string[];
}

export type DraftResultType =
  | { status: 'ok'; suggestions: Suggestion[] }
  | { status: 'not-configured' }
  | { status: 'rate-limited' }
  | { status: 'busy' }
  | { status: 'error' };

/** 일정에 넣을 장소 수. 날마다 활동 시간 ÷ 3(최대 4곳) */
export function draftPlaceCount(trip: TripInfo): number {
  const total = dayHours(trip).reduce((sum, h) => sum + Math.min(MAX_PER_DAY, Math.round(h / HOURS_PER_PLACE)), 0);
  return Math.min(MAX_SUGGESTIONS - SPARE_COUNT, Math.max(1, total));
}

const clean = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

/** AI 응답 검증. 이름이 없거나 겹치는 항목은 버린다 */
export function parseSuggestions(raw: unknown): Suggestion[] {
  const places = (raw as { places?: unknown })?.places;
  if (!Array.isArray(places)) return [];
  const seen = new Set<string>();
  const list: Suggestion[] = [];
  for (const item of places.slice(0, MAX_SUGGESTIONS) as Record<string, unknown>[]) {
    const name = clean(item?.name, 60);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    list.push({
      name,
      localName: clean(item.localName, 80) || name,
      category: clean(item.category, 20) || '기타',
      reason: clean(item.reason, 80),
      ...(parseSlot(item.slot) ? { slot: parseSlot(item.slot) } : {}),
      spare: item.spare === true,
    });
  }
  return list;
}

export async function requestDraft(body: DraftRequest, signal?: AbortSignal): Promise<DraftResultType> {
  try {
    const res = await fetch('/api/draft', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
    if (res.status === 501) return { status: 'not-configured' };
    if (res.status === 429) return { status: 'rate-limited' };
    if (res.status === 503) return { status: 'busy' };
    if (!res.ok) return { status: 'error' };
    const suggestions = parseSuggestions(await res.json());
    return suggestions.length ? { status: 'ok', suggestions } : { status: 'error' };
  } catch (error) {
    if (signal?.aborted) throw error;
    return { status: 'error' };
  }
}

interface ResolveOptions {
  city: string;
  /** 도착 공항 위치 */
  center: LatLng;
  /** 이미 있거나 뺀 장소 id */
  skipIds?: Set<string>;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
  search?: (query: string, signal?: AbortSignal) => Promise<Place[]>;
}

/** 제안받은 이름을 지도에서 확인한다. 못 찾은 곳은 버리고 개수를 센다 */
export async function resolveSuggestions(
  suggestions: Suggestion[],
  { city, center, skipIds, signal, onProgress, search = searchPlaces }: ResolveOptions,
): Promise<{ places: Place[]; spares: Place[]; missed: number }> {
  const places: Place[] = [];
  const spares: Place[] = [];
  const used = new Set(skipIds);
  let missed = 0;

  const findNear = async (query: string) => {
    try {
      return (await search(query, signal)).find((p) => haversineKm(center, p) <= MAX_DISTANCE_KM);
    } catch {
      return undefined;
    }
  };

  for (const [i, s] of suggestions.entries()) {
    if (signal?.aborted) break;
    let match = await findNear(s.localName);
    if (!match && !signal?.aborted) match = await findNear(`${s.name} ${city}`);
    if (!match) missed += 1;
    else if (!used.has(match.id)) {
      used.add(match.id);
      (s.spare ? spares : places).push({
        id: match.id,
        name: s.name,
        ...(s.localName !== s.name ? { localName: s.localName } : {}),
        category: s.category,
        lat: match.lat,
        lng: match.lng,
        ...(match.address ? { address: match.address } : {}),
        ...(s.reason ? { note: s.reason } : {}),
        ...(s.slot ? { slot: s.slot } : {}),
      });
    }
    onProgress?.(i + 1, suggestions.length);
  }
  return { places, spares, missed };
}
