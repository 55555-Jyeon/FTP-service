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

  it('빈 검색어는 앞쪽 목록, 없는 말은 빈 목록', () => {
    expect(searchAirports('', 5)).toHaveLength(5);
    expect(searchAirports('zzzz')).toEqual([]);
  });

  it('표시 이름과 장소로 바꾼다', () => {
    const nrt = findAirport('NRT')!;
    expect(airportLabel(nrt)).toBe('도쿄 (NRT)');
    expect(airportPlace(nrt)).toMatchObject({ id: 'airport-NRT', category: '공항', lat: nrt.lat });
    expect(findAirport('XXX')).toBeUndefined();
  });
});
