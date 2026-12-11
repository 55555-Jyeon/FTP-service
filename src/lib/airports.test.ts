import { describe, expect, it } from 'vitest';
import { airportLabel, airportPlace, AIRPORTS, findAirport, searchAirports } from './airports';

describe('airports', () => {
  it('코드가 겹치지 않고 좌표가 유효하다', () => {
    expect(new Set(AIRPORTS.map((a) => a.code)).size).toBe(AIRPORTS.length);
    expect(AIRPORTS.every((a) => Math.abs(a.lat) <= 90 && Math.abs(a.lng) <= 180)).toBe(true);
  });

  it('코드·도시·국가로 찾는다', () => {
    expect(searchAirports('nrt')[0].code).toBe('NRT');
    expect(searchAirports('도쿄').map((a) => a.code)).toEqual(['NRT', 'HND']);
    expect(searchAirports('일본').length).toBeGreaterThan(3);
  });

  it('빈 검색어는 전체, 없는 말은 빈 목록', () => {
    expect(searchAirports('')).toHaveLength(AIRPORTS.length);
    expect(searchAirports('zzzz')).toEqual([]);
  });

  it('검색 결과를 자르지 않는다', () => {
    expect(searchAirports('일본')).toHaveLength(AIRPORTS.filter((a) => a.country === '일본').length);
  });

  it('도착지는 해외를 앞에 놓는다', () => {
    const list = searchAirports('', { abroadFirst: true });
    expect(list).toHaveLength(AIRPORTS.length);
    expect(list[0].country).toBe('일본');
    expect(list[list.length - 1].country).toBe('대한민국');
  });

  it('표시 이름과 장소로 바꾼다', () => {
    const nrt = findAirport('NRT')!;
    expect(airportLabel(nrt)).toBe('도쿄 (NRT)');
    expect(airportPlace(nrt)).toMatchObject({ id: 'airport-NRT', category: '공항', lat: nrt.lat });
    expect(findAirport('XXX')).toBeUndefined();
  });
});
