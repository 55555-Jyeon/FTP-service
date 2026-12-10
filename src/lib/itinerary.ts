import type { ItineraryDay, Place } from '../types';
import { balanceSlots, isMeal, slotRank, type SlotType } from './slots';
import { MAX_TRIP_DAYS } from './trip';
import { centroidOf, haversineKm, type LatLng } from './geo';

export interface RoutePoint extends LatLng {
  id: string;
  slot?: SlotType;
}

export const MIN_DAYS = 1;
export const MAX_DAYS = MAX_TRIP_DAYS;
const MAX_KMEANS_ITERATIONS = 25;

/** 하루의 시작점·끝점 */
export interface RouteEnds {
  start?: LatLng;
  end?: LatLng;
}

/** 여행 정보가 있을 때 날짜별 조건 */
export interface DayPlan {
  start?: Place;
  end?: Place;
  /** 그날 방문할 장소 수 */
  capacity: number;
  /** 그날 넣을 수 있는 시간대. 없으면 전부 */
  slots?: SlotType[];
}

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
function assignWithCapacity(points: RoutePoint[], centers: LatLng[], capacities: number[]): number[] {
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
    if (assignment[i] !== -1 || counts[c] >= capacities[c]) continue;
    assignment[i] = c;
    counts[c] += 1;
  }
  return assignment;
}

/** 중심을 옮겨 가며 배정을 반복한다 */
function balance(points: RoutePoint[], seeds: LatLng[], capacities: number[]): RoutePoint[][] {
  let centers = seeds;
  let assignment: number[] = [];

  for (let iter = 0; iter < MAX_KMEANS_ITERATIONS; iter++) {
    const next = assignWithCapacity(points, centers, capacities);
    const changed = next.some((c, i) => c !== assignment[i]);
    assignment = next;
    if (!changed) break;
    centers = centers.map((_, c) => centroidOf(points.filter((_, i) => assignment[i] === c)));
  }

  return centers.map((_, c) => points.filter((_, i) => assignment[i] === c));
}

/** 크기 제한이 있는 k-means. 결과는 묶음별 점 목록 */
export function clusterBalanced(points: RoutePoint[], k: number): RoutePoint[][] {
  const capacity = Math.ceil(points.length / k);
  return balance(points, pickSeeds(points, k), new Array<number>(k).fill(capacity));
}

export function pathLengthKm(path: LatLng[]): number {
  let total = 0;
  for (let i = 1; i < path.length; i++) total += haversineKm(path[i - 1], path[i]);
  return total;
}

/** 시작점 → 경로 → 끝점 거리. 없는 쪽은 빼고 센다 */
function routeCostKm(route: LatLng[], { start, end }: RouteEnds): number {
  const inner = pathLengthKm(route);
  if (route.length === 0) return inner;
  return (
    inner + (start ? haversineKm(start, route[0]) : 0) + (end ? haversineKm(route[route.length - 1], end) : 0)
  );
}

/** from에서 시작해 가장 가까운 곳을 차례로 잇는다 */
function chainFrom(points: RoutePoint[], from: LatLng): RoutePoint[] {
  const remaining = [...points];
  const route: RoutePoint[] = [];
  while (remaining.length > 0) {
    const last: LatLng = route[route.length - 1] ?? from;
    let best = 0;
    remaining.forEach((p, i) => {
      if (haversineKm(last, p) < haversineKm(last, remaining[best]) - 1e-12) best = i;
    });
    route.push(...remaining.splice(best, 1));
  }
  return route;
}

/** 점심과 저녁을 붙여 놓지 않도록 매기는 거리 벌점 */
const BACK_TO_BACK_MEAL_KM = 5;

/** 시간대가 있는 곳은 그 순서를 지키고, 나머지는 거리가 가장 덜 늘어나는 곳에 끼운다 */
function orderBySlot(points: RoutePoint[], ends: RouteEnds): RoutePoint[] {
  const cost = (route: RoutePoint[]) =>
    routeCostKm(route, ends) +
    route.filter((p, i) => i > 0 && isMeal(p.slot) && isMeal(route[i - 1].slot)).length * BACK_TO_BACK_MEAL_KM;
  const inOrder = (route: RoutePoint[]) => {
    const ranks = route.flatMap((p) => (p.slot ? [slotRank(p.slot)] : []));
    return ranks.every((rank, i) => i === 0 || ranks[i - 1] <= rank);
  };
  const insert = (route: RoutePoint[], point: RoutePoint, at: number) => [
    ...route.slice(0, at),
    point,
    ...route.slice(at),
  ];

  let route = points.filter((p) => p.slot).sort((a, b) => slotRank(a.slot!) - slotRank(b.slot!));
  for (const point of points.filter((p) => !p.slot)) {
    const options = Array.from({ length: route.length + 1 }, (_, i) => insert(route, point, i));
    route = options.reduce((best, option) => (cost(option) < cost(best) - 1e-9 ? option : best));
  }

  let improved = true;
  while (improved) {
    improved = false;
    for (let from = 0; from < route.length; from++) {
      for (let to = 0; to < route.length; to++) {
        if (from === to) continue;
        const rest = route.filter((_, i) => i !== from);
        const candidate = insert(rest, route[from], to);
        if (inOrder(candidate) && cost(candidate) < cost(route) - 1e-9) {
          route = candidate;
          improved = true;
        }
      }
    }
  }
  return route;
}

/**
 * 방문 순서를 정한다. 가까운 곳부터 잇고, 구간 뒤집기(2-opt)로 꼬임을 편다.
 * - 시작점이 있으면 거기서부터, 끝점만 있으면 끝점에서 거꾸로 잇는다
 * - 둘 다 없으면 묶음 중심에서 가장 먼 점에서 출발하는 편도 경로
 */
export function orderRoute(points: RoutePoint[], ends: RouteEnds = {}): RoutePoint[] {
  if (points.some((p) => p.slot)) return orderBySlot(points, ends);
  const { start, end } = ends;
  const anchored = Boolean(start || end);
  if (points.length <= (anchored ? 1 : 2)) return [...points];

  let route: RoutePoint[];
  if (start) route = chainFrom(points, start);
  else if (end) route = chainFrom(points, end).reverse();
  else {
    const first = points[indexOfFarthest(points, centroidOf(points))];
    route = [first, ...chainFrom(points.filter((p) => p !== first), first)];
  }

  let improved = true;
  let currentLength = routeCostKm(route, ends);
  while (improved) {
    improved = false;
    for (let a = 0; a < route.length - 1; a++) {
      for (let b = a + 1; b < route.length; b++) {
        const candidate = [...route.slice(0, a), ...route.slice(a, b + 1).reverse(), ...route.slice(b + 1)];
        const candidateLength = routeCostKm(candidate, ends);
        if (candidateLength < currentLength - 1e-9) {
          route = candidate;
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

/** 시작점·끝점이 있으면 그 구간 거리도 담고 하루 합계에 넣는다 */
export function toItineraryDay(day: number, route: RoutePoint[], ends: RouteEnds = {}): ItineraryDay {
  const legKm = route.slice(1).map((p, i) => round2(haversineKm(route[i], p)));
  const fromStart = ends.start && route.length > 0 ? round2(haversineKm(ends.start, route[0])) : undefined;
  const toEnd = ends.end && route.length > 0 ? round2(haversineKm(route[route.length - 1], ends.end)) : undefined;
  const total = legKm.reduce((sum, d) => sum + d, 0) + (fromStart ?? 0) + (toEnd ?? 0);
  return {
    day,
    placeIds: route.map((p) => p.id),
    legKm,
    ...(fromStart !== undefined ? { fromLodgingKm: fromStart } : {}),
    ...(toEnd !== undefined ? { toLodgingKm: toEnd } : {}),
    totalKm: round2(total),
  };
}

const roundTrip = (lodging?: LatLng): RouteEnds => ({ start: lodging, end: lodging });

/** 그날의 시작점·끝점. 일정에 날짜별 값이 없으면(여행 정보 없는 일정) 숙소 왕복 */
export function dayEnds(day: { start?: Place; end?: Place } | undefined, lodging?: Place): { start?: Place; end?: Place } {
  return day?.start || day?.end ? { start: day.start, end: day.end } : { start: lodging, end: lodging };
}

export function clampDayCount(requested: number, placeCount: number): number {
  const days = Math.min(MAX_DAYS, Math.max(MIN_DAYS, Math.floor(requested) || MIN_DAYS));
  return Math.min(days, Math.max(placeCount, 1));
}

const withEnds = (day: ItineraryDay, { start, end }: DayPlan): ItineraryDay => ({
  ...day,
  ...(day.placeIds.length && start ? { start } : {}),
  ...(day.placeIds.length && end ? { end } : {}),
});

/**
 * 날짜별 조건대로 묶는다. 장소가 없는 날도 빈 일정으로 남긴다.
 * 첫날·마지막 날 묶음은 각각 도착·출발 지점에서 가까운 장소를 씨앗으로 삼고,
 * 중간 날은 가까운 묶음 순으로 놓는다.
 */
function buildPlannedDays(places: RoutePoint[], plans: DayPlan[]): ItineraryDay[] {
  const active = plans.map((_, i) => i).filter((i) => plans[i].capacity > 0);
  const lastDay = plans.length - 1;
  const seeds = new Map<number, RoutePoint>();
  const unused = () => places.filter((p) => ![...seeds.values()].includes(p));
  const nearest = (to: LatLng) =>
    unused().reduce((best, p) => (haversineKm(p, to) < haversineKm(best, to) ? p : best));

  const firstAnchor = plans[0]?.start;
  const lastAnchor = plans[lastDay]?.end;
  if (active.includes(0) && firstAnchor) seeds.set(0, nearest(firstAnchor));
  if (lastDay > 0 && active.includes(lastDay) && lastAnchor) seeds.set(lastDay, nearest(lastAnchor));
  for (const i of active) {
    if (seeds.has(i)) continue;
    const chosen = [...seeds.values()];
    const spread = (p: RoutePoint) =>
      chosen.length ? Math.min(...chosen.map((c) => haversineKm(p, c))) : haversineKm(p, centroidOf(places));
    seeds.set(i, unused().reduce((best, p) => (spread(p) > spread(best) ? p : best)));
  }

  const clustered = balance(
    places,
    active.map((i) => seeds.get(i)!),
    active.map((i) => plans[i].capacity),
  );
  const groups = balanceSlots(
    clustered,
    active.map((i) => plans[i].slots),
  );
  const byDay = new Map(active.map((day, c) => [day, groups[c]]));

  const middle = active.filter((i) => i !== 0 && i !== lastDay);
  const remaining = middle.map((i) => byDay.get(i)!);
  let from = centroidOf(byDay.get(0) ?? places);
  for (const day of middle) {
    let best = 0;
    remaining.forEach((g, i) => {
      if (haversineKm(from, centroidOf(g)) < haversineKm(from, centroidOf(remaining[best])) - 1e-12) best = i;
    });
    const [group] = remaining.splice(best, 1);
    byDay.set(day, group);
    from = centroidOf(group);
  }

  return plans.map((plan, i) => {
    const ends = { start: plan.start, end: plan.end };
    return withEnds(toItineraryDay(i + 1, orderRoute(byDay.get(i) ?? [], ends), ends), plan);
  });
}

/**
 * 장소들을 일수만큼 동선이 짧게 묶고 하루 안의 방문 순서를 정한다. 같은 입력이면 항상 같은 결과.
 * 숙소가 있으면 매일 숙소에서 출발해 숙소로 돌아온다.
 * plans(여행 정보가 있을 때)가 있으면 일수·날짜별 장소 수·시작점·끝점을 거기서 가져온다.
 */
export function buildItinerary(
  places: RoutePoint[],
  requestedDays: number,
  lodging?: LatLng,
  plans?: DayPlan[],
): ItineraryDay[] {
  if (places.length === 0) return [];
  if (plans?.length) return buildPlannedDays(places, plans);
  const dayCount = clampDayCount(requestedDays, places.length);
  const groups = orderGroups(clusterBalanced(places, dayCount));
  const ends = roundTrip(lodging);
  return groups.map((group, i) => toItineraryDay(i + 1, orderRoute(group, ends), ends));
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
  // 여행 일정은 날짜마다 활동 시간이 달라 초안의 장소 수를 넘길 수 없다
  const limited = draft.some((d) => d.start || d.end);
  for (const [i, day] of (days as AiPlanDay[]).entries()) {
    if (!day || !Array.isArray(day.placeIds)) return fallback;
    if (day.placeIds.length === 0 && draft[i].placeIds.length > 0) return fallback;
    if (limited && day.placeIds.length > draft[i].placeIds.length) return fallback;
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
    const { start, end } = draft[i];
    const planned = start || end;
    const ends = planned ? { start, end } : roundTrip(lodging);
    return {
      ...toItineraryDay(i + 1, route, ends),
      ...(planned ? { ...(start ? { start } : {}), ...(end ? { end } : {}) } : {}),
      ...(theme ? { theme } : {}),
      ...(tips.length ? { tips } : {}),
    };
  });

  const cleanSummary = cleanText(summary, 300);
  return { days: merged, usedAi: true, ...(cleanSummary ? { summary: cleanSummary } : {}) };
}
