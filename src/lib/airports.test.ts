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

  it('검색어가 없으면 고른 지역만 준다', () => {
    const abroad = searchAirports('', { region: 'abroad' });
    const domestic = searchAirports('', { region: 'domestic' });
    expect(abroad[0].country).toBe('일본');
    expect(abroad.some((a) => a.country === '대한민국')).toBe(false);
    expect(domestic.every((a) => a.country === '대한민국')).toBe(true);
    expect(abroad.length + domestic.length).toBe(AIRPORTS.length);
  });

  it('검색어가 있으면 지역과 상관없이 찾고, 고른 지역을 앞에 놓는다', () => {
    expect(searchAirports('제주', { region: 'abroad' })[0].code).toBe('CJU');
    const list = searchAirports('국제공항', { region: 'abroad' });
    expect(list[0].country).not.toBe('대한민국');
    expect(list.some((a) => a.country === '대한민국')).toBe(true);
  });

  it('같은 나라는 붙어 있어 국가별로 묶을 수 있다', () => {
    const countries = AIRPORTS.map((a) => a.country);
    const groups = countries.filter((c, i) => c !== countries[i - 1]);
    expect(groups).toHaveLength(new Set(countries).size);
  });

  it('표시 이름과 장소로 바꾼다', () => {
    const nrt = findAirport('NRT')!;
    expect(airportLabel(nrt)).toBe('도쿄 (NRT)');
    expect(airportPlace(nrt)).toMatchObject({ id: 'airport-NRT', category: '공항', lat: nrt.lat });
    expect(findAirport('XXX')).toBeUndefined();
  });
});
