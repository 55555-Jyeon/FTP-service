import type { ItineraryDay } from '../types';
import { centroidOf, haversineKm, type LatLng } from './geo';

export interface RoutePoint extends LatLng {
  id: string;
}

export const MIN_DAYS = 1;
export const MAX_DAYS = 7;
const MAX_KMEANS_ITERATIONS = 25;

const round2 = (value: number) => Math.round(value * 100) / 100;

/** 좌표 목록에서 기준점과 가장 먼 점의 인덱스 (동률이면 앞쪽) */
function indexOfFarthest(points: LatLng[], from: LatLng): number {
  let best = 0;
  let bestDist = -1;
  points.forEach((p, i) => {
    const d = haversineKm(p, from);
    if (d > bestDist + 1e-12) {
      best = i;
      bestDist = d;
    }
  });
  return best;
}

/** 첫 중심은 전체 중심에서 가장 먼 점, 이후는 기존 중심들과 최소 거리가 가장 큰 점 */
function pickSeeds(points: RoutePoint[], k: number): LatLng[] {
  const seeds: LatLng[] = [points[indexOfFarthest(points, centroidOf(points))]];
  while (seeds.length < k) {
    let best = 0;
    let bestDist = -1;
    points.forEach((p, i) => {
      const d = Math.min(...seeds.map((s) => haversineKm(p, s)));
      if (d > bestDist + 1e-12) {
        best = i;
        bestDist = d;
      }
    });
    seeds.push(points[best]);
  }
  return seeds;
}

/** 각 묶음 최소 1개, 최대 capacity개를 지키며 가까운 중심부터 배정 */
function assignWithCapacity(points: RoutePoint[], centers: LatLng[], capacity: number): number[] {
  const assignment = new Array<number>(points.length).fill(-1);
  const counts = new Array<number>(centers.length).fill(0);

  centers.forEach((center, c) => {
    let best = -1;
    let bestDist = Infinity;
    points.forEach((p, i) => {
      if (assignment[i] !== -1) return;
      const d = haversineKm(p, center);
      if (d < bestDist - 1e-12) {
        best = i;
        bestDist = d;
      }
    });
    assignment[best] = c;
    counts[c] += 1;
  });

  const pairs: { i: number; c: number; d: number }[] = [];
  points.forEach((p, i) => {
    if (assignment[i] !== -1) return;
    centers.forEach((center, c) => pairs.push({ i, c, d: haversineKm(p, center) }));
  });
  pairs.sort((a, b) => a.d - b.d || a.i - b.i || a.c - b.c);
  for (const { i, c } of pairs) {
    if (assignment[i] !== -1 || counts[c] >= capacity) continue;
    assignment[i] = c;
    counts[c] += 1;
  }
  return assignment;
}

/** 크기 제한이 있는 k-means. 결과는 묶음별 점 목록 */
export function clusterBalanced(points: RoutePoint[], k: number): RoutePoint[][] {
  const capacity = Math.ceil(points.length / k);
  let centers = pickSeeds(points, k);
  let assignment: number[] = [];

  for (let iter = 0; iter < MAX_KMEANS_ITERATIONS; iter++) {
    const next = assignWithCapacity(points, centers, capacity);
    const changed = next.some((c, i) => c !== assignment[i]);
    assignment = next;
    if (!changed) break;
    centers = centers.map((_, c) => centroidOf(points.filter((_, i) => assignment[i] === c)));
  }

  return centers.map((_, c) => points.filter((_, i) => assignment[i] === c));
}

export function pathLengthKm(path: LatLng[]): number {
  let total = 0;
  for (let i = 1; i < path.length; i++) total += haversineKm(path[i - 1], path[i]);
  return total;
}

/** 숙소가 있으면 숙소 → 경로 → 숙소 왕복 거리, 없으면 경로 길이 */
function routeCostKm(route: LatLng[], lodging?: LatLng): number {
  const inner = pathLengthKm(route);
  if (!lodging || route.length === 0) return inner;
  return inner + haversineKm(lodging, route[0]) + haversineKm(route[route.length - 1], lodging);
}

/**
 * 방문 순서를 정한다. 가까운 곳부터 잇고, 구간 뒤집기(2-opt)로 꼬임을 편다.
 * - 숙소가 없으면 묶음 중심에서 가장 먼 점에서 출발하는 편도 경로
 * - 숙소가 있으면 숙소에서 출발해 숙소로 돌아오는 왕복 경로
 */
export function orderRoute(points: RoutePoint[], lodging?: LatLng): RoutePoint[] {
  if (points.length <= (lodging ? 1 : 2)) return [...points];

  const remaining = [...points];
  const route: RoutePoint[] = lodging
    ? []
    : remaining.splice(indexOfFarthest(remaining, centroidOf(remaining)), 1);
  while (remaining.length > 0) {
    const last: LatLng = route[route.length - 1] ?? lodging!;
    let best = 0;
    remaining.forEach((p, i) => {
      if (haversineKm(last, p) < haversineKm(last, remaining[best]) - 1e-12) best = i;
    });
    route.push(...remaining.splice(best, 1));
  }

  let improved = true;
  let currentLength = routeCostKm(route, lodging);
  while (improved) {
    improved = false;
    for (let a = 0; a < route.length - 1; a++) {
      for (let b = a + 1; b < route.length; b++) {
        const candidate = [...route.slice(0, a), ...route.slice(a, b + 1).reverse(), ...route.slice(b + 1)];
        const candidateLength = routeCostKm(candidate, lodging);
        if (candidateLength < currentLength - 1e-9) {
          route.splice(0, route.length, ...candidate);
          currentLength = candidateLength;
          improved = true;
        }
      }
    }
  }
  return route;
}

/** 묶음 순서: 전체 중심에서 가장 먼 묶음부터, 가까운 묶음 순으로 */
function orderGroups(groups: RoutePoint[][]): RoutePoint[][] {
  const centers = groups.map((g) => centroidOf(g));
  const remaining = groups.map((_, i) => i);
  const order = remaining.splice(indexOfFarthest(centers, centroidOf(centers)), 1);
  while (remaining.length > 0) {
    const last = centers[order[order.length - 1]];
    let best = 0;
    remaining.forEach((g, i) => {
      if (haversineKm(last, centers[g]) < haversineKm(last, centers[remaining[best]]) - 1e-12) best = i;
    });
    order.push(...remaining.splice(best, 1));
  }
  return order.map((i) => groups[i]);
}

/** 숙소가 있으면 숙소 → 첫 장소, 마지막 장소 → 숙소 거리도 담고 하루 합계에 넣는다 */
export function toItineraryDay(day: number, route: RoutePoint[], lodging?: LatLng): ItineraryDay {
  const legKm = route.slice(1).map((p, i) => round2(haversineKm(route[i], p)));
  const between = legKm.reduce((sum, d) => sum + d, 0);
  if (!lodging || route.length === 0) {
    return { day, placeIds: route.map((p) => p.id), legKm, totalKm: round2(between) };
  }
  const fromLodgingKm = round2(haversineKm(lodging, route[0]));
  const toLodgingKm = round2(haversineKm(route[route.length - 1], lodging));
  return {
    day,
    placeIds: route.map((p) => p.id),
    legKm,
    fromLodgingKm,
    toLodgingKm,
    totalKm: round2(between + fromLodgingKm + toLodgingKm),
  };
}

export function clampDayCount(requested: number, placeCount: number): number {
  const days = Math.min(MAX_DAYS, Math.max(MIN_DAYS, Math.floor(requested) || MIN_DAYS));
  return Math.min(days, Math.max(placeCount, 1));
}

/**
 * 장소들을 일수만큼 동선이 짧게 묶고 하루 안의 방문 순서를 정한다. 같은 입력이면 항상 같은 결과.
 * 숙소가 있으면 매일 숙소에서 출발해 숙소로 돌아오는 순서로 정한다.
 */
export function buildItinerary(places: RoutePoint[], requestedDays: number, lodging?: LatLng): ItineraryDay[] {
  if (places.length === 0) return [];
  const dayCount = clampDayCount(requestedDays, places.length);
  const groups = orderGroups(clusterBalanced(places, dayCount));
  return groups.map((group, i) => toItineraryDay(i + 1, orderRoute(group, lodging), lodging));
}

/* ---------- AI 응답 검증 ---------- */

export interface AiPlanDay {
  day?: unknown;
  theme?: unknown;
  tips?: unknown;
  placeIds?: unknown;
}

export interface MergedPlan {
  days: ItineraryDay[];
  summary?: string;
  /** AI가 준 일자 구성이 유효해 그대로 썼는지 */
  usedAi: boolean;
}

const MAX_THEME_LENGTH = 40;
const MAX_TIP_LENGTH = 120;
const MAX_TIPS = 3;

const cleanText = (value: unknown, max: number) =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined;

const cleanTips = (value: unknown) =>
  Array.isArray(value)
    ? value
        .map((tip) => cleanText(tip, MAX_TIP_LENGTH))
        .filter((tip): tip is string => Boolean(tip))
        .slice(0, MAX_TIPS)
    : [];

/**
 * AI 응답을 검증해 일정에 합친다.
 * 일수가 같고 모든 장소가 정확히 한 번씩 들어 있을 때만 AI 구성을 쓰고, 아니면 초안을 그대로 돌려준다.
 */
export function mergeAiPlan(
  draft: ItineraryDay[],
  places: RoutePoint[],
  aiPlan: unknown,
  lodging?: LatLng,
): MergedPlan {
  const fallback: MergedPlan = { days: draft, usedAi: false };
  if (!aiPlan || typeof aiPlan !== 'object') return fallback;

  const { days, summary } = aiPlan as { days?: unknown; summary?: unknown };
  if (!Array.isArray(days) || days.length !== draft.length) return fallback;

  const byId = new Map(places.map((p) => [p.id, p]));
  const seen = new Set<string>();
  for (const day of days as AiPlanDay[]) {
    if (!day || !Array.isArray(day.placeIds) || day.placeIds.length === 0) return fallback;
    for (const id of day.placeIds) {
      if (typeof id !== 'string' || !byId.has(id) || seen.has(id)) return fallback;
      seen.add(id);
    }
  }
  if (seen.size !== places.length) return fallback;

  const merged = (days as AiPlanDay[]).map((day, i) => {
    const route = (day.placeIds as string[]).map((id) => byId.get(id)!);
    const theme = cleanText(day.theme, MAX_THEME_LENGTH);
    const tips = cleanTips(day.tips);
    return {
      ...toItineraryDay(i + 1, route, lodging),
      ...(theme ? { theme } : {}),
      ...(tips.length ? { tips } : {}),
    };
  });

  const cleanSummary = cleanText(summary, 300);
  return { days: merged, usedAi: true, ...(cleanSummary ? { summary: cleanSummary } : {}) };
}
