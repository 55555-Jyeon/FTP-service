import type { LatLng } from './geo';

export type TransitResultType =
  | { status: 'ok'; minutes: number; lines: string[] }
  | { status: 'no-route' }
  | { status: 'rate-limited' }
  | { status: 'error' };

const DAY_MS = 24 * 60 * 60 * 1000;
const LOCAL_HOUR = 10;

/**
 * 조회에 쓸 출발 시각. 먼 날짜는 시간표가 없을 수 있어,
 * 그날과 같은 요일의 가까운 날짜(내일 이후)에서 현지 10시를 UTC로 준다. 시차는 경도로 어림한다.
 */
export function sampleDeparture(startDate: string | undefined, day: number, lng: number, now = new Date()): string {
  const tomorrow = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) + DAY_MS;
  let date = tomorrow;
  if (startDate) {
    const weekday = new Date(Date.parse(`${startDate}T00:00:00Z`) + (day - 1) * DAY_MS).getUTCDay();
    date += ((weekday - new Date(tomorrow).getUTCDay() + 7) % 7) * DAY_MS;
  }
  return new Date(date + (LOCAL_HOUR - Math.round(lng / 15)) * 60 * 60 * 1000).toISOString();
}

export async function requestTransit(
  from: LatLng,
  to: LatLng,
  time: string,
  signal?: AbortSignal,
): Promise<TransitResultType> {
  try {
    const res = await fetch('/api/transit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: [from.lat, from.lng], to: [to.lat, to.lng], time }),
      signal,
    });
    if (res.status === 404) return { status: 'no-route' };
    if (res.status === 429) return { status: 'rate-limited' };
    if (!res.ok) return { status: 'error' };
    const { minutes, lines } = (await res.json()) as { minutes?: unknown; lines?: unknown };
    return typeof minutes === 'number' && minutes > 0 && Array.isArray(lines)
      ? { status: 'ok', minutes, lines: lines.filter((l): l is string => typeof l === 'string') }
      : { status: 'error' };
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    return { status: 'error' };
  }
}
