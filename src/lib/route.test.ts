import { describe, expect, it } from 'vitest';
import { parseRoute, tripHash, tripInfoHash, TRIPS_HASH } from './route';

describe('parseRoute', () => {
  it('여행 계획 주소를 읽는다', () => {
    expect(parseRoute(tripHash('folder-1'))).toEqual({ name: 'trip', id: 'folder-1', view: 'plan' });
  });

  it('예약 정보 주소를 읽는다', () => {
    expect(parseRoute(tripInfoHash('folder-1'))).toEqual({ name: 'trip', id: 'folder-1', view: 'info' });
  });

  it('내 여행 주소를 읽는다', () => {
    expect(parseRoute(TRIPS_HASH)).toEqual({ name: 'trips' });
  });

  it('그 밖의 주소는 메인', () => {
    for (const hash of ['', '#/', '#/trip/', '#/unknown', '#/trip/%', '#/trip/a/other']) {
      expect(parseRoute(hash)).toEqual({ name: 'home' });
    }
  });
});
