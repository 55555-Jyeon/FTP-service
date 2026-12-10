// Vercel Serverless Function — 실제 이동 시간·도로 경로 (OpenRouteService 무료 플랜)
// API 키는 Vercel 환경 변수 ORS_API_KEY에만 둔다. 키는 account.heigit.org에서 카드 없이 발급한다.
// 대중교통은 ORS가 지원하지 않아 도보·자동차만 받는다.

const ORS_URL = 'https://api.heigit.org/openrouteservice/v2/directions';
const PROFILE_BY_MODE: Record<string, string> = {
  walking: 'foot-walking',
  driving: 'driving-car',
};
const MAX_DAYS = 14;
/** ORS 경유지 제한(50) 이하 */
const MAX_POINTS_PER_DAY = 50;
/** 장소 좌표가 도로에서 떨어져 있어도 가까운 도로에 붙이도록 허용하는 반경(m) */
const SNAP_RADIUS_M = 1000;
/** 하루 경로 선의 최대 점 개수 (넘으면 고르게 솎아 낸다) */
const MAX_PATH_POINTS = 1500;
const TIMEOUT_MS = 20_000;

type Coordinate = [number, number];

interface Leg {
  durationSec: number;
  distanceM: number;
}

interface DayRoute {
  legs: Leg[];
  /** 도로를 따라가는 경로 [위도, 경도] */
  path: Coordinate[];
}

/** 경로를 못 받은 날의 원인 (진단용, 키는 담지 않음) */
interface DayFailure {
  status: number;
  message: string;
}

function parseBody(raw: unknown): any {
  if (typeof raw !== 'string') return raw ?? {};
  try {
    return JSON.parse(raw || '{}');
  } catch {
    return {};
  }
}

const isCoordinate = (value: unknown): value is Coordinate =>
  Array.isArray(value) &&
  value.length === 2 &&
  value.every((n) => typeof n === 'number' && Number.isFinite(n)) &&
  Math.abs(value[0]) <= 180 &&
  Math.abs(value[1]) <= 90;

function parseDays(days: unknown): Coordinate[][] | null {
  if (!Array.isArray(days) || days.length === 0 || days.length > MAX_DAYS) return null;
  const parsed: Coordinate[][] = [];
  for (const day of days) {
    if (!Array.isArray(day) || day.length > MAX_POINTS_PER_DAY || !day.every(isCoordinate)) return null;
    parsed.push(day);
  }
  return parsed;
}

const round5 = (n: number) => Math.round(n * 1e5) / 1e5;

/** GeoJSON [경도, 위도] → [위도, 경도], 소수 5자리(약 1m)로 줄이고 연속 중복·과다한 점을 덜어 낸다 */
function toPath(coordinates: unknown): Coordinate[] {
  if (!Array.isArray(coordinates)) return [];
  const path: Coordinate[] = [];
  for (const c of coordinates) {
    if (!Array.isArray(c) || !Number.isFinite(c[0]) || !Number.isFinite(c[1])) continue;
    const point: Coordinate = [round5(c[1]), round5(c[0])];
    const last = path[path.length - 1];
    if (!last || last[0] !== point[0] || last[1] !== point[1]) path.push(point);
  }
  if (path.length <= MAX_PATH_POINTS) return path;
  const step = (path.length - 1) / (MAX_PATH_POINTS - 1);
  return Array.from({ length: MAX_PATH_POINTS }, (_, i) => path[Math.round(i * step)]);
}

class RateLimitedError extends Error {}

async function readErrorMessage(res: Response): Promise<string> {
  try {
    const data: any = await res.json();
    const error = data?.error;
    const message = typeof error === 'string' ? error : error?.message ?? JSON.stringify(error ?? data);
    return String(message).slice(0, 200);
  } catch {
    return res.statusText;
  }
}

async function fetchDayRoute(
  apiKey: string,
  profile: string,
  coordinates: Coordinate[],
  signal: AbortSignal,
): Promise<DayRoute | DayFailure> {
  if (coordinates.length < 2) return { legs: [], path: [] };

  const res = await fetch(`${ORS_URL}/${profile}/geojson`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/geo+json', Authorization: apiKey },
    body: JSON.stringify({
      coordinates,
      radiuses: coordinates.map(() => SNAP_RADIUS_M),
      // 구간별 시간(segments)은 instructions가 켜져 있어야 응답에 들어온다
      instructions: true,
    }),
    signal,
  });
  if (res.status === 429) throw new RateLimitedError();
  // 경로를 못 찾은 날은 비워 두고 다른 날은 살린다
  if (!res.ok) return { status: res.status, message: await readErrorMessage(res) };

  const data: any = await res.json();
  const feature = data?.features?.[0];
  const segments = feature?.properties?.segments;
  if (!Array.isArray(segments) || segments.length !== coordinates.length - 1) {
    return { status: 200, message: 'UNEXPECTED_RESPONSE_SHAPE' };
  }
  return {
    legs: segments.map((s: any) => ({
      durationSec: Math.round(Number(s?.duration) || 0),
      distanceM: Math.round(Number(s?.distance) || 0),
    })),
    path: toPath(feature?.geometry?.coordinates),
  };
}

const isFailure = (r: DayRoute | DayFailure): r is DayFailure => 'status' in r;

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const apiKey = process.env.ORS_API_KEY;
  if (!apiKey) {
    return res.status(501).json({ error: 'ROUTING_NOT_CONFIGURED' });
  }

  const body = parseBody(req.body);
  const profile = PROFILE_BY_MODE[body?.mode];
  const days = parseDays(body?.days);
  if (!profile || !days) {
    return res.status(400).json({ error: 'INVALID_REQUEST' });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const results = await Promise.all(days.map((day) => fetchDayRoute(apiKey, profile, day, controller.signal)));
    const dayFailures = results.filter(isFailure);

    // 이동할 구간이 있는 날이 모두 실패하면 키·주소 문제일 가능성이 커서 원인을 그대로 알린다
    const routedDays = days.filter((day) => day.length >= 2).length;
    if (routedDays > 0 && dayFailures.length === routedDays) {
      const { status, message } = dayFailures[0];
      return res.status(502).json({ error: 'ROUTING_UPSTREAM_ERROR', upstreamStatus: status, message });
    }
    return res.status(200).json({
      days: results.map((r) => (isFailure(r) ? null : r.legs)),
      paths: results.map((r) => (isFailure(r) || r.path.length < 2 ? null : r.path)),
      ...(dayFailures.length ? { failures: dayFailures } : {}),
    });
  } catch (error: any) {
    if (error instanceof RateLimitedError) return res.status(429).json({ error: 'ROUTING_RATE_LIMITED' });
    const timedOut = error?.name === 'AbortError';
    return res.status(timedOut ? 504 : 500).json({ error: timedOut ? 'ROUTING_TIMEOUT' : 'ROUTING_FAILED' });
  } finally {
    clearTimeout(timer);
  }
}
