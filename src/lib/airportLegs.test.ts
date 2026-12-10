import { afterEach, describe, expect, it, vi } from 'vitest';
import { legMode, requestDayTravel } from './airportLegs';
import type { Place } from '../types';

const spot: Place = { id: 's', name: '장소', category: '관광지', lat: 35, lng: 139 };
const airport: Place = { id: 'airport-HND', name: '하네다', category: '공항', lat: 35.5, lng: 139.7 };

type Point = [number, number];
const [A, B, C, D]: Point[] = [
  [140, 35],
  [139, 35],
  [139.1, 35],
  [139.2, 35],
];

/** 보낸 좌표대로 구간(이동 수단별 시간)과 경로를 돌려주는 가짜 서버 */
function stubServer(failMode?: string) {
  const sent: { mode: string; days: Point[][] }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { mode: string; days: Point[][] };
      sent.push(body);
      if (body.mode === failMode) return new Response('', { status: 429 });
      const durationSec = body.mode === 'driving' ? 1 : 10;
      return Response.json({
        days: body.days.map((day) => day.slice(1).map(() => ({ durationSec, distanceM: 100 }))),
        paths: body.days.map((day) => (day.length < 2 ? [] : day.map(([lng, lat]) => [lat, lng]))),
      });
    }),
  );
  return sent;
}

afterEach(() => vi.unstubAllGlobals());

describe('legMode', () => {
  it('도보에서 공항을 오가는 구간만 차량', () => {
    expect(legMode('walking', airport, spot)).toBe('driving');
    expect(legMode('walking', spot, airport)).toBe('driving');
    expect(legMode('walking', spot, spot)).toBe('walking');
    expect(legMode('transit', airport, spot)).toBe('transit');
  });
});

describe('requestDayTravel', () => {
  it('도보는 공항 구간을 빼고 요청하고, 그 구간만 차량으로 받아 이어 붙인다', async () => {
    const sent = stubServer();
    const result = await requestDayTravel('walking', [[A, B, C], [C, D, A]], [{ start: true }, { end: true }]);

    expect(sent).toEqual([
      { mode: 'walking', days: [[B, C], [C, D]] },
      { mode: 'driving', days: [[A, B], [D, A]] },
    ]);
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.days.map((legs) => legs?.map((l) => l.durationSec))).toEqual([
      [1, 10],
      [10, 1],
    ]);
    expect(result.paths[0]).toHaveLength(4);
  });

  it('당일 여행(양끝이 공항)이고 장소가 한 곳이면 차량 구간 둘만 남는다', async () => {
    stubServer();
    const result = await requestDayTravel('walking', [[A, B, A]], [{ start: true, end: true }]);
    expect(result).toMatchObject({ status: 'ok', days: [[{ durationSec: 1 }, { durationSec: 1 }]] });
  });

  it('공항 구간이 없거나 차량이면 그대로 한 번 요청한다', async () => {
    const sent = stubServer();
    await requestDayTravel('walking', [[B, C]], [{}]);
    await requestDayTravel('driving', [[A, B]], [{ start: true }]);
    expect(sent).toEqual([
      { mode: 'walking', days: [[B, C]] },
      { mode: 'driving', days: [[A, B]] },
    ]);
  });

  it('차량 요청이 실패하면 그 상태를 돌려준다', async () => {
    stubServer('driving');
    expect(await requestDayTravel('walking', [[A, B]], [{ start: true }])).toEqual({ status: 'rate-limited' });
  });
});
