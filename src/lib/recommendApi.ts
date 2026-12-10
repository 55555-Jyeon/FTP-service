import type { ItineraryDay, Place } from '../types';

export interface RecommendRequest {
  folderName: string;
  country: string;
  /** 있으면 매일 이 숙소에서 출발해 돌아오는 일정 */
  lodging?: Pick<Place, 'name' | 'lat' | 'lng'>;
  draft: {
    day: number;
    places: Pick<Place, 'id' | 'name' | 'category' | 'lat' | 'lng'>[];
    /** 여행 일정의 그날 시작·끝 지점 이름 */
    start?: string;
    end?: string;
  }[];
}

export type RecommendResultType =
  | { status: 'ok'; plan: unknown }
  | { status: 'not-configured' }
  | { status: 'rate-limited' }
  | { status: 'error'; message: string };

export function buildRecommendRequest(
  folderName: string,
  country: string,
  draft: ItineraryDay[],
  places: Place[],
  lodging?: Place | null,
): RecommendRequest {
  const byId = new Map(places.map((p) => [p.id, p]));
  return {
    folderName,
    country,
    ...(lodging ? { lodging: { name: lodging.name, lat: lodging.lat, lng: lodging.lng } } : {}),
    draft: draft.map((day) => ({
      day: day.day,
      ...(day.start ? { start: day.start.name } : {}),
      ...(day.end ? { end: day.end.name } : {}),
      places: day.placeIds
        .map((id) => byId.get(id))
        .filter((p): p is Place => Boolean(p))
        .map(({ id, name, category, lat, lng }) => ({ id, name, category, lat, lng })),
    })),
  };
}

/** /api/recommend 호출. 서버에 AI 키가 없으면 not-configured, 무료 한도 초과는 rate-limited, 그 외 실패는 error */
export async function requestAiPlan(body: RecommendRequest, signal?: AbortSignal): Promise<RecommendResultType> {
  try {
    const res = await fetch('/api/recommend', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
    if (res.status === 501) return { status: 'not-configured' };
    if (res.status === 429) return { status: 'rate-limited' };
    if (!res.ok) return { status: 'error', message: `AI 응답 실패 (${res.status})` };
    const json = (await res.json()) as { plan?: unknown };
    return { status: 'ok', plan: json.plan };
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    return { status: 'error', message: 'AI 서버에 연결하지 못했습니다' };
  }
}
