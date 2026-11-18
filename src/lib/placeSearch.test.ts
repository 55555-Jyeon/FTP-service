import { describe, expect, it } from 'vitest';
import { pickPlaceName, toCategoryLabel, toPlace } from './placeSearch';
import { buildDirectionsUrl } from './googleMaps';

describe('toCategoryLabel', () => {
  it('세부 type을 먼저, 없으면 class로 분류한다', () => {
    expect(toCategoryLabel('amenity', 'cafe')).toBe('카페');
    expect(toCategoryLabel('shop', 'clothes')).toBe('쇼핑');
    expect(toCategoryLabel('unknown', 'unknown')).toBe('기타');
    expect(toCategoryLabel()).toBe('기타');
  });
});

describe('toPlace', () => {
  const base = { osm_type: 'node', osm_id: 123, lat: '35.1', lon: '139.2', category: 'tourism', type: 'museum' };

  it('검색 결과를 장소로 바꾼다', () => {
    expect(toPlace({ ...base, name: '박물관', display_name: '박물관, 도쿄, 일본' })).toEqual({
      id: 'osm-node-123',
      name: '박물관',
      category: '박물관',
      lat: 35.1,
      lng: 139.2,
      address: '박물관, 도쿄, 일본',
    });
  });

  it('이름이 비면 주소 첫 부분을 이름으로 쓴다', () => {
    expect(toPlace({ ...base, name: '', display_name: '시부야역, 도쿄' })?.name).toBe('시부야역');
  });

  it('좌표·id·이름이 없으면 null', () => {
    expect(toPlace({ ...base, lat: 'x', name: 'a' })).toBeNull();
    expect(toPlace({ ...base, osm_id: undefined, name: 'a' })).toBeNull();
    expect(toPlace({ ...base })).toBeNull();
  });
});

describe('pickPlaceName (한글 이름 우선)', () => {
  it('한국어 이름이 있으면 한국어, 현지 이름은 localName으로', () => {
    expect(pickPlaceName({ namedetails: { name: '渋谷スカイ', 'name:ko': '시부야 스카이', 'name:en': 'Shibuya Sky' } })).toEqual({
      name: '시부야 스카이',
      localName: '渋谷スカイ',
    });
  });

  it('한국어 이름이 없고 현지 이름이 일본어면 영어 이름', () => {
    expect(pickPlaceName({ namedetails: { name: '渋谷エクセルホテル東急', 'name:en': 'Shibuya Excel Hotel Tokyu' } })).toEqual({
      name: 'Shibuya Excel Hotel Tokyu',
      localName: '渋谷エクセルホテル東急',
    });
  });

  it('현지 이름이 한글·라틴 문자면 그대로 쓰고 localName은 없음', () => {
    expect(pickPlaceName({ namedetails: { name: '경복궁', 'name:en': 'Gyeongbokgung' } })).toEqual({ name: '경복궁' });
    expect(pickPlaceName({ namedetails: { name: 'Café de Flore', 'name:en': 'Cafe de Flore' } })).toEqual({
      name: 'Café de Flore',
    });
  });

  it('다른 언어 이름이 없으면 현지 이름, namedetails가 없으면 name 필드', () => {
    expect(pickPlaceName({ namedetails: { name: '一蘭' } })).toEqual({ name: '一蘭' });
    expect(pickPlaceName({ name: '一蘭' })).toEqual({ name: '一蘭' });
  });
});

describe('buildDirectionsUrl', () => {
  const p = (n: number) => ({ lat: 35 + n / 100, lng: 139 });

  it('0곳이면 null, 1곳이면 검색 URL', () => {
    expect(buildDirectionsUrl([])).toBeNull();
    expect(buildDirectionsUrl([p(0)])).toBe('https://www.google.com/maps/search/?api=1&query=35%2C139');
  });

  it('출발·도착·경유지를 순서대로 넣는다', () => {
    const url = new URL(buildDirectionsUrl([p(0), p(1), p(2), p(3)], 'walking')!);
    expect(url.searchParams.get('origin')).toBe('35,139');
    expect(url.searchParams.get('destination')).toBe('35.03,139');
    expect(url.searchParams.get('waypoints')).toBe('35.01,139|35.02,139');
    expect(url.searchParams.get('travelmode')).toBe('walking');
  });

  it('경유지는 최대 9개', () => {
    const url = new URL(buildDirectionsUrl(Array.from({ length: 13 }, (_, i) => p(i)))!);
    expect(url.searchParams.get('waypoints')!.split('|')).toHaveLength(9);
  });
});
