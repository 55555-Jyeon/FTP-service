import { describe, expect, it } from 'vitest';
import type { Folder } from '../types';
import { reconcile, serialize } from './sync';

const trip = (id: string, name = id): Folder => ({ id, name, country: '일본', places: [], itinerary: null });
const json = (id: string, name = id) => serialize(trip(id, name));
const names = (folders: Folder[]) => folders.map((f) => f.name);

describe('serialize', () => {
  it('다시 받아 올 수 있는 이동 시간과 경로는 빼고 저장한다', () => {
    const itinerary = { dayCount: 1, days: [], source: 'local' as const, createdAt: 1, travel: {}, routePaths: {} };
    const saved = JSON.parse(serialize({ ...trip('a'), itinerary }));
    expect(saved.itinerary).toEqual({ dayCount: 1, days: [], source: 'local', createdAt: 1 });
  });
});

describe('reconcile', () => {
  it('처음에는 양쪽을 합치고 브라우저에만 있는 여행을 올린다', () => {
    const result = reconcile([trip('mine')], { cloud: json('cloud') }, {});
    expect(names(result.folders)).toEqual(['mine', 'cloud']);
    expect(Object.keys(result.writes)).toEqual(['mine']);
    expect(result.base).toEqual({ cloud: json('cloud') });
  });

  it('한쪽만 바뀌었으면 바뀐 쪽을 따른다', () => {
    const base = { a: json('a'), b: json('b') };
    const local = [trip('a', '여기서 바꿈'), trip('b')];
    const remote = { a: json('a'), b: json('b', '저기서 바꿈') };
    const result = reconcile(local, remote, base);
    expect(names(result.folders)).toEqual(['여기서 바꿈', '저기서 바꿈']);
    expect(result.writes).toEqual({ a: json('a', '여기서 바꿈') });
  });

  it('둘 다 바뀌었으면 지금 보고 있는 브라우저 쪽을 남긴다', () => {
    const result = reconcile([trip('a', '여기')], { a: json('a', '저기') }, { a: json('a') });
    expect(names(result.folders)).toEqual(['여기']);
    expect(result.writes).toEqual({ a: json('a', '여기') });
  });

  it('다른 기기에서 지운 여행은 지운다. 그 사이 여기서 고쳤으면 다시 올린다', () => {
    const base = { a: json('a'), b: json('b') };
    const result = reconcile([trip('a'), trip('b', '고침')], {}, base);
    expect(names(result.folders)).toEqual(['고침']);
    expect(Object.keys(result.writes)).toEqual(['b']);
    expect(result.base).toEqual({});
  });

  it('여기서 지운 여행은 계정에서도 지운다. 다른 기기에서 고쳤으면 되살린다', () => {
    const base = { a: json('a'), b: json('b') };
    const result = reconcile([], { a: json('a'), b: json('b', '저기서 고침') }, base);
    expect(result.deletes).toEqual(['a']);
    expect(names(result.folders)).toEqual(['저기서 고침']);
  });

  it('내용이 같으면 브라우저의 값(받아 둔 이동 시간 포함)을 그대로 둔다', () => {
    const local = [{ ...trip('a'), itinerary: { dayCount: 1, days: [], source: 'local' as const, createdAt: 1, travel: {} } }];
    const result = reconcile(local, { a: serialize(local[0]) }, {});
    expect(result.folders[0]).toBe(local[0]);
    expect(result.writes).toEqual({});
  });

  it('읽을 수 없는 저장 값은 건드리지 않는다', () => {
    const result = reconcile([], { broken: '{' }, {});
    expect(result.folders).toEqual([]);
    expect(result.deletes).toEqual([]);
  });
});
