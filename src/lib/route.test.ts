import { describe, expect, it } from 'vitest';
import { parseRoute, tripHash } from './route';

describe('parseRoute', () => {
  it('여행 주소를 읽는다', () => {
    expect(parseRoute(tripHash('folder-1'))).toEqual({ name: 'trip', id: 'folder-1' });
  });

  it('그 밖의 주소는 메인', () => {
    for (const hash of ['', '#/', '#/trip/', '#/unknown', '#/trip/%']) expect(parseRoute(hash)).toEqual({ name: 'home' });
  });
});
