import { afterEach, describe, expect, it, vi } from 'vitest';
import { draftPlaceCount, parseSuggestions, requestDraft, resolveSuggestions, type Suggestion } from './draft';
import type { Place, TripInfo } from '../types';

const trip: TripInfo = {
  originCode: 'ICN',
  destinationCode: 'HND',
  startDate: '2027-03-14',
  endDate: '2027-03-16',
};

const suggestion = (name: string, over: Partial<Suggestion> = {}): Suggestion => ({
  name,
  localName: `${name}-local`,
  category: '관광지',
  reason: '이유',
  spare: false,
  ...over,
});

const found = (id: string, lat = 35.68, lng = 139.76): Place => ({ id, name: id, category: '기타', lat, lng });
const center = { lat: 35.55, lng: 139.78 };

describe('draftPlaceCount', () => {
  it('날마다 활동 시간 ÷ 3(최대 4곳)을 더한다', () => {
    expect(draftPlaceCount(trip)).toBe(12);
    expect(draftPlaceCount({ ...trip, arrivalTime: '13:30', departureTime: '18:00' })).toBe(8);
  });

  it('활동 시간이 없어도 1곳은 받고, 합계는 40 - 예비를 넘지 않는다', () => {
    expect(draftPlaceCount({ ...trip, endDate: trip.startDate, arrivalTime: '23:00' })).toBe(1);
    expect(draftPlaceCount({ ...trip, endDate: '2027-03-27' })).toBe(34);
  });
});

describe('parseSuggestions', () => {
  it('이름 없는 항목과 중복을 버리고 긴 값은 자른다', () => {
    const list = parseSuggestions({
      places: [
        { name: ' 센소지 ', localName: '浅草寺', category: '종교시설', reason: 'a'.repeat(200), spare: true, slot: 'morning' },
        { name: '센소지' },
        { name: '' },
        null,
        { name: '긴자' },
      ],
    });
    expect(list.map((s) => s.name)).toEqual(['센소지', '긴자']);
    expect(list[0]).toMatchObject({ localName: '浅草寺', spare: true, slot: 'morning' });
    expect(list[1].slot).toBeUndefined();
    expect(list[0].reason).toHaveLength(80);
    expect(list[1]).toMatchObject({ localName: '긴자', category: '기타', spare: false });
  });

  it('형식이 틀리면 빈 목록', () => {
    expect(parseSuggestions(null)).toEqual([]);
    expect(parseSuggestions({ places: 'x' })).toEqual([]);
  });
});

describe('resolveSuggestions', () => {
  it('현지어 이름으로 찾고, 없으면 한글 이름+도시로 찾아 일정용·예비로 나눈다', async () => {
    const search = vi.fn(async (query: string) => {
      if (query === '센소지-local') return [found('a')];
      if (query === '긴자 도쿄') return [found('b')];
      return [];
    });
    const progress: number[] = [];
    const result = await resolveSuggestions([suggestion('센소지'), suggestion('긴자', { spare: true })], {
      city: '도쿄',
      center,
      search,
      onProgress: (done) => progress.push(done),
    });

    expect(result.places).toEqual([
      { id: 'a', name: '센소지', localName: '센소지-local', category: '관광지', lat: 35.68, lng: 139.76, note: '이유' },
    ]);
    expect(result.spares.map((p) => p.id)).toEqual(['b']);
    expect(result.missed).toBe(0);
    expect(progress).toEqual([1, 2]);
  });

  it('100km 밖·검색 실패·뺀 곳·같은 곳은 버린다', async () => {
    const search = vi.fn(async (query: string) => {
      if (query.startsWith('먼곳')) return [found('far', 34.7, 135.5)];
      if (query.startsWith('오류')) throw new Error('429');
      if (query.startsWith('뺀곳')) return [found('x')];
      return [found('same')];
    });
    const result = await resolveSuggestions(
      ['먼곳', '오류', '뺀곳', '하나', '둘'].map((n) => suggestion(n)),
      { city: '도쿄', center, search, skipIds: new Set(['x']) },
    );
    expect(result.places.map((p) => p.id)).toEqual(['same']);
    expect(result.missed).toBe(2);
  });

  it('중단되면 더 찾지 않는다', async () => {
    const controller = new AbortController();
    const search = vi.fn(async () => {
      controller.abort();
      return [found('a')];
    });
    await resolveSuggestions([suggestion('하나'), suggestion('둘')], {
      city: '도쿄',
      center,
      search,
      signal: controller.signal,
    });
    expect(search).toHaveBeenCalledTimes(1);
  });
});

describe('requestDraft', () => {
  afterEach(() => vi.unstubAllGlobals());
  const body = { city: '도쿄', country: '일본', days: 3, concept: '먹방', count: 12, spareCount: 6, pinned: [], excluded: [] };
  const stub = (response: Response) => vi.stubGlobal('fetch', vi.fn(async () => response));

  it('상태 코드를 구분한다', async () => {
    stub(new Response('', { status: 501 }));
    expect(await requestDraft(body)).toEqual({ status: 'not-configured' });
    stub(new Response('', { status: 429 }));
    expect(await requestDraft(body)).toEqual({ status: 'rate-limited' });
    stub(new Response('', { status: 500 }));
    expect(await requestDraft(body)).toEqual({ status: 'error' });
    stub(Response.json({ places: [{ name: '긴자' }] }));
    expect(await requestDraft(body)).toMatchObject({ status: 'ok', suggestions: [{ name: '긴자' }] });
    stub(Response.json({ places: [] }));
    expect(await requestDraft(body)).toEqual({ status: 'error' });
  });
});
