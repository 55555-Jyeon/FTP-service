import { afterEach, describe, expect, it, vi } from 'vitest';
import { requestTransit, sampleDeparture } from './transitApi';

describe('sampleDeparture', () => {
  const now = new Date('2026-12-10T00:00:00Z'); // 목요일

  it('여행 날짜와 같은 요일의 내일 이후 가장 가까운 날, 현지 10시를 UTC로 준다', () => {
    // 2027-03-06(토) 1일차 → 2026-12-12(토), 도쿄 10시 = 01:00Z
    expect(sampleDeparture('2027-03-06', 1, 139.7, now)).toBe('2026-12-12T01:00:00.000Z');
  });

  it('일차를 더한 날짜의 요일을 쓴다', () => {
    expect(sampleDeparture('2027-03-06', 3, 139.7, now)).toBe('2026-12-14T01:00:00.000Z');
  });

  it('같은 요일이 오늘이면 다음 주로 넘긴다', () => {
    expect(sampleDeparture('2026-12-17', 1, 0, now)).toBe('2026-12-17T10:00:00.000Z');
  });

  it('여행 날짜가 없으면 내일을 쓴다', () => {
    expect(sampleDeparture(undefined, 1, 139.7, now)).toBe('2026-12-11T01:00:00.000Z');
  });
});

describe('requestTransit', () => {
  const from = { lat: 35.55, lng: 139.78 };
  const to = { lat: 35.71, lng: 139.8 };
  const respond = (status: number, body: unknown = {}) =>
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status })));

  afterEach(() => vi.unstubAllGlobals());

  it('시간과 노선을 돌려준다', async () => {
    respond(200, { minutes: 26, lines: ['H 東京メトロ'] });
    expect(await requestTransit(from, to, 't')).toEqual({ status: 'ok', minutes: 26, lines: ['H 東京メトロ'] });
  });

  it.each([
    [404, 'no-route'],
    [429, 'rate-limited'],
    [502, 'error'],
  ])('%i 응답은 %s', async (code, status) => {
    respond(code);
    expect(await requestTransit(from, to, 't')).toEqual({ status });
  });

  it('형식이 틀린 응답은 error', async () => {
    respond(200, { minutes: 'x' });
    expect(await requestTransit(from, to, 't')).toEqual({ status: 'error' });
  });
});
