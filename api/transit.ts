// Vercel Serverless Function — 대중교통 경로 시간 (Transitous 무료 API)
// 사용 조건(https://transitous.org/api/): 오픈소스·비상업 프로젝트만, 앱 이름·연락처를 담은 User-Agent, 출처 표시.
// 한 번에 한 구간만 받는다.

const PLAN_URL = 'https://api.transitous.org/api/v1/plan';
const USER_AGENT = 'FTP-service/0.1 (+https://github.com/55555-Jyeon/FTP-service)';
const TIMEOUT_MS = 20_000;

interface RouteResult {
  minutes: number;
  /** 타는 순서대로의 노선. 걸어가는 게 빠르면 비어 있다 */
  lines: string[];
}

const toMinutes = (seconds: number) => Math.max(1, Math.round(seconds / 60));

const shortest = (list: unknown): any =>
  (Array.isArray(list) ? list : [])
    .filter((i: any) => Number.isFinite(i?.duration) && Array.isArray(i?.legs))
    .sort((a: any, b: any) => a.duration - b.duration)[0];

/** Transitous 응답에서 가장 짧은 경로를 고른다. 도보가 더 빠르면 도보 */
export function pickRoute(data: unknown): RouteResult | null {
  const transit = shortest((data as any)?.itineraries);
  const walk = shortest((data as any)?.direct);
  const best = walk && (!transit || walk.duration <= transit.duration) ? walk : transit;
  if (!best) return null;
  const lines = best.legs
    .filter((leg: any) => leg?.mode !== 'WALK')
    .map((leg: any) => [leg?.routeShortName, leg?.agencyName].filter(Boolean).join(' '))
    .filter(Boolean);
  return { minutes: toMinutes(best.duration), lines };
}

function parseBody(raw: unknown): any {
  if (typeof raw !== 'string') return raw ?? {};
  try {
    return JSON.parse(raw || '{}');
  } catch {
    return {};
  }
}

const isLatLng = (value: unknown): value is [number, number] =>
  Array.isArray(value) &&
  value.length === 2 &&
  value.every((n) => typeof n === 'number' && Number.isFinite(n)) &&
  Math.abs(value[0]) <= 90 &&
  Math.abs(value[1]) <= 180;

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const { from, to, time } = parseBody(req.body);
  if (!isLatLng(from) || !isLatLng(to) || typeof time !== 'string' || Number.isNaN(Date.parse(time))) {
    return res.status(400).json({ error: 'INVALID_REQUEST' });
  }

  const query = new URLSearchParams({ fromPlace: from.join(','), toPlace: to.join(','), time });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const upstream = await fetch(`${PLAN_URL}?${query}`, {
      headers: { 'User-Agent': USER_AGENT },
      signal: controller.signal,
    });
    if (upstream.status === 429) return res.status(429).json({ error: 'TRANSIT_RATE_LIMITED' });
    if (!upstream.ok) return res.status(502).json({ error: 'TRANSIT_UPSTREAM_ERROR', upstreamStatus: upstream.status });
    const route = pickRoute(await upstream.json());
    return route ? res.status(200).json(route) : res.status(404).json({ error: 'NO_ROUTE' });
  } catch (error: any) {
    const timedOut = error?.name === 'AbortError';
    return res.status(timedOut ? 504 : 500).json({ error: timedOut ? 'TRANSIT_TIMEOUT' : 'TRANSIT_FAILED' });
  } finally {
    clearTimeout(timer);
  }
}
