import { describe, expect, it } from 'vitest';
import {
  buildItinerary,
  clampDayCount,
  dayEnds,
  clusterBalanced,
  mergeAiPlan,
  orderRoute,
  pathLengthKm,
  type RoutePoint,
} from './itinerary';

// 서울 두 지역(강북 A, 강남 B)에 3곳씩
const areaA: RoutePoint[] = [
  { id: 'a1', lat: 37.5796, lng: 126.977 },
  { id: 'a2', lat: 37.5826, lng: 126.9831 },
  { id: 'a3', lat: 37.5759, lng: 126.9768 },
];
const areaB: RoutePoint[] = [
  { id: 'b1', lat: 37.5113, lng: 127.0981 },
  { id: 'b2', lat: 37.5145, lng: 127.1059 },
  { id: 'b3', lat: 37.5087, lng: 127.0632 },
];
const mixed = [areaA[0], areaB[0], areaA[1], areaB[1], areaA[2], areaB[2]];

const allIds = (days: { placeIds: string[] }[]) => days.flatMap((d) => d.placeIds).sort();

describe('clampDayCount', () => {
  it('1~7일 범위와 장소 수를 넘지 않는다', () => {
    expect(clampDayCount(0, 5)).toBe(1);
    expect(clampDayCount(20, 30)).toBe(14);
    expect(clampDayCount(4, 2)).toBe(2);
    expect(clampDayCount(Number.NaN, 3)).toBe(1);
    expect(clampDayCount(2.7, 5)).toBe(2);
  });
});

describe('clusterBalanced', () => {
  it('떨어진 두 지역을 각각 한 묶음으로 나눈다', () => {
    const groups = clusterBalanced(mixed, 2).map((g) => g.map((p) => p.id).sort());
    expect(groups).toEqual(expect.arrayContaining([['a1', 'a2', 'a3'], ['b1', 'b2', 'b3']]));
  });

  it('한 묶음에 ceil(n/k)개를 넘기지 않고 빈 묶음이 없다', () => {
    const groups = clusterBalanced([...areaA, ...areaB, { id: 'a4', lat: 37.578, lng: 126.979 }], 3);
    expect(groups).toHaveLength(3);
    groups.forEach((g) => {
      expect(g.length).toBeGreaterThan(0);
      expect(g.length).toBeLessThanOrEqual(3);
    });
  });
});

describe('orderRoute', () => {
  it('일직선 위의 점을 끝에서 끝으로 순서대로 잇는다', () => {
    const line: RoutePoint[] = [0, 3, 1, 4, 2].map((x) => ({ id: `p${x}`, lat: 37.5, lng: 127 + x * 0.01 }));
    const ids = orderRoute(line).map((p) => p.id);
    expect([ids, [...ids].reverse()]).toContainEqual(['p0', 'p1', 'p2', 'p3', 'p4']);
  });

  it('입력 순서보다 경로가 길어지지 않는다', () => {
    expect(pathLengthKm(orderRoute(mixed))).toBeLessThanOrEqual(pathLengthKm(mixed));
  });
});

describe('숙소 왕복', () => {
  // 숙소(0) 오른쪽으로 일직선 1~4. 왕복이면 가까운 쪽부터 가서 먼 쪽에서 돌아오는 게 최단
  const lodging = { lat: 37.5, lng: 127 };
  const line: RoutePoint[] = [3, 1, 4, 2].map((x) => ({ id: `p${x}`, lat: 37.5, lng: 127 + x * 0.01 }));

  it('숙소에서 출발해 숙소로 돌아오는 최단 순서로 정한다', () => {
    const ids = orderRoute(line, { start: lodging, end: lodging }).map((p) => p.id);
    expect([ids, [...ids].reverse()]).toContainEqual(['p1', 'p2', 'p3', 'p4']);
  });

  it('숙소 왕복 거리를 일정에 담고 합계에 넣는다', () => {
    const [day] = buildItinerary(line, 1, lodging);
    expect(day.fromLodgingKm).toBeGreaterThan(0);
    expect(day.toLodgingKm).toBeGreaterThan(0);
    const sum = day.legKm.reduce((s, x) => s + x, 0) + day.fromLodgingKm! + day.toLodgingKm!;
    expect(day.totalKm).toBeCloseTo(sum, 1);
  });

  it('숙소가 없으면 숙소 거리 필드가 없다', () => {
    const [day] = buildItinerary(line, 1);
    expect(day).not.toHaveProperty('fromLodgingKm');
    expect(day).not.toHaveProperty('toLodgingKm');
  });

  it('장소가 1곳이어도 왕복 거리를 계산한다', () => {
    const [day] = buildItinerary([line[0]], 1, lodging);
    expect(day.legKm).toEqual([]);
    expect(day.fromLodgingKm).toBe(day.toLodgingKm);
  });

  it('AI 구성을 합칠 때도 숙소 거리를 다시 계산한다', () => {
    const draft = buildItinerary(line, 1, lodging);
    const merged = mergeAiPlan(draft, line, { days: [{ placeIds: ['p4', 'p3', 'p2', 'p1'] }] }, lodging);
    expect(merged.usedAi).toBe(true);
    expect(merged.days[0].fromLodgingKm).toBeGreaterThan(merged.days[0].toLodgingKm!);
  });
});

describe('buildItinerary', () => {
  it('장소가 없으면 빈 배열', () => {
    expect(buildItinerary([], 3)).toEqual([]);
  });

  it('모든 장소를 정확히 한 번씩 일자에 배정하고 거리를 계산한다', () => {
    const days = buildItinerary(mixed, 2);
    expect(days.map((d) => d.day)).toEqual([1, 2]);
    expect(allIds(days)).toEqual(mixed.map((p) => p.id).sort());
    days.forEach((d) => {
      expect(d.legKm).toHaveLength(d.placeIds.length - 1);
      expect(d.totalKm).toBeCloseTo(d.legKm.reduce((s, x) => s + x, 0), 1);
    });
  });

  it('일수가 장소 수보다 많으면 장소 수만큼만 만든다', () => {
    expect(buildItinerary(areaA, 5)).toHaveLength(3);
  });

  it('같은 입력이면 같은 결과', () => {
    expect(buildItinerary(mixed, 2)).toEqual(buildItinerary(mixed, 2));
  });
});

describe('mergeAiPlan', () => {
  const draft = buildItinerary(mixed, 2);

  it('유효한 AI 구성은 그 순서로 거리를 다시 계산하고 테마·팁을 붙인다', () => {
    const ai = {
      summary: '요약',
      days: [
        { theme: '강남', tips: ['팁1', '', 3], placeIds: ['b3', 'b1', 'b2'] },
        { theme: '강북', placeIds: ['a1', 'a2', 'a3'] },
      ],
    };
    const merged = mergeAiPlan(draft, mixed, ai);
    expect(merged.usedAi).toBe(true);
    expect(merged.summary).toBe('요약');
    expect(merged.days[0]).toMatchObject({ day: 1, theme: '강남', tips: ['팁1'], placeIds: ['b3', 'b1', 'b2'] });
    expect(merged.days[0].legKm).toHaveLength(2);
    expect(merged.days[1].tips).toBeUndefined();
  });

  it.each([
    ['null', null],
    ['일수 불일치', { days: [{ placeIds: mixed.map((p) => p.id) }] }],
    ['없는 id', { days: [{ placeIds: ['a1', 'a2', 'a3'] }, { placeIds: ['b1', 'b2', 'zz'] }] }],
    ['중복 id', { days: [{ placeIds: ['a1', 'a2', 'a3'] }, { placeIds: ['b1', 'b2', 'a1'] }] }],
    ['누락', { days: [{ placeIds: ['a1', 'a2', 'a3'] }, { placeIds: ['b1', 'b2'] }] }],
    ['빈 일자', { days: [{ placeIds: [...mixed.map((p) => p.id)] }, { placeIds: [] }] }],
  ])('%s 이면 초안을 그대로 쓴다', (_, ai) => {
    expect(mergeAiPlan(draft, mixed, ai)).toEqual({ days: draft, usedAi: false });
  });
});

describe('여행 날짜별 조건', () => {
  const at = (id: string, lng: number) => ({ id, name: id, category: '', lat: 35, lng });
  const places = [at('a', 139.1), at('b', 139.2), at('c', 139.8), at('d', 139.9)];
  const airport = at('airport', 140.4);
  const hotel = at('hotel', 139.5);

  it('첫날은 도착 공항에서, 마지막 날은 출발 공항에서 끝난다', () => {
    const days = buildItinerary(places, 2, hotel, [
      { start: airport, end: hotel, capacity: 2 },
      { start: hotel, end: airport, capacity: 2 },
    ]);
    expect(days.map((d) => [d.start?.id, d.end?.id])).toEqual([
      ['airport', 'hotel'],
      ['hotel', 'airport'],
    ]);
    expect(days.flatMap((d) => d.placeIds).sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(days[0].fromLodgingKm).toBeGreaterThan(0);
  });

  it('장소 수 0인 날과 장소가 일수보다 적은 날은 빈 일정으로 남는다', () => {
    const days = buildItinerary([places[0]], 3, undefined, [
      { start: airport, capacity: 0 },
      { capacity: 1 },
      { end: airport, capacity: 0 },
    ]);
    expect(days.map((d) => d.placeIds)).toEqual([[], ['a'], []]);
    expect(days[0]).toMatchObject({ totalKm: 0 });
    expect(days[0].start).toBeUndefined();
  });

  it('당일 여행은 공항에서 시작해 공항에서 끝난다', () => {
    const [day] = buildItinerary(places, 1, undefined, [{ start: airport, end: airport, capacity: 4 }]);
    expect(day.placeIds).toHaveLength(4);
    expect([day.start?.id, day.end?.id]).toEqual(['airport', 'airport']);
  });

  it('AI가 날짜별 장소 수를 넘기면 초안을 쓰고, 지키면 시작·끝점을 유지한다', () => {
    const draft = buildItinerary(places, 2, hotel, [
      { start: airport, end: hotel, capacity: 1 },
      { start: hotel, end: airport, capacity: 3 },
    ]);
    const over = { days: [{ placeIds: ['a', 'b'] }, { placeIds: ['c', 'd'] }] };
    expect(mergeAiPlan(draft, places, over, hotel).usedAi).toBe(false);

    const ok = { days: [{ placeIds: ['d'] }, { placeIds: ['a', 'b', 'c'] }] };
    const merged = mergeAiPlan(draft, places, ok, hotel);
    expect(merged.usedAi).toBe(true);
    expect(merged.days[0]).toMatchObject({ start: airport, end: hotel });
  });

  it('날짜별 값이 없는 예전 일정은 숙소 왕복으로 본다', () => {
    expect(dayEnds({}, hotel)).toEqual({ start: hotel, end: hotel });
    expect(dayEnds({ end: airport }, hotel)).toEqual({ start: undefined, end: airport });
  });
});
