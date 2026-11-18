import { beforeEach, describe, expect, it } from 'vitest';
import { usePlaceStore } from './usePlaceStore';
import type { Itinerary, Place } from '../types';

const initial = usePlaceStore.getState();
const place: Place = { id: 'x1', name: '테스트', category: '기타', lat: 1, lng: 2 };
const itinerary: Itinerary = { dayCount: 1, days: [], source: 'local', createdAt: 1 };

const folderOf = (id: string) => usePlaceStore.getState().folders.find((f) => f.id === id)!;

beforeEach(() => {
  usePlaceStore.setState(initial, true);
});

describe('usePlaceStore', () => {
  it('폴더를 만들면 선택되고, 삭제하면 다른 폴더가 선택된다', () => {
    const id = usePlaceStore.getState().addFolder('오사카', '일본');
    expect(usePlaceStore.getState().selectedFolderId).toBe(id);
    expect(folderOf(id)).toMatchObject({ name: '오사카', country: '일본', places: [], itinerary: null });

    usePlaceStore.getState().removeFolder(id);
    expect(usePlaceStore.getState().selectedFolderId).toBe('folder-sample');
  });

  it('마지막 폴더를 지우면 선택이 비워진다', () => {
    usePlaceStore.getState().removeFolder('folder-sample');
    expect(usePlaceStore.getState()).toMatchObject({ folders: [], selectedFolderId: null });
  });

  it('이름을 바꾼다', () => {
    usePlaceStore.getState().renameFolder('folder-sample', '도쿄', '日本');
    expect(folderOf('folder-sample')).toMatchObject({ name: '도쿄', country: '日本' });
  });

  it('장소를 담으면 일정이 무효화되고, 같은 장소는 중복으로 담기지 않는다', () => {
    const { setItinerary, addPlaceToFolder } = usePlaceStore.getState();
    setItinerary('folder-sample', itinerary);
    addPlaceToFolder('folder-sample', place);
    addPlaceToFolder('folder-sample', place);
    const folder = folderOf('folder-sample');
    expect(folder.places.filter((p) => p.id === 'x1')).toHaveLength(1);
    expect(folder.itinerary).toBeNull();
  });

  it('이동 시간·경로는 같은 일정(createdAt)일 때만 저장된다', () => {
    const { setItinerary, setTravelTimes } = usePlaceStore.getState();
    const path: [number, number][] = [
      [1, 2],
      [3, 4],
    ];
    setItinerary('folder-sample', itinerary);
    setTravelTimes('folder-sample', 999, 'walking', [[]], [path]);
    expect(folderOf('folder-sample').itinerary?.travel).toBeUndefined();

    setTravelTimes('folder-sample', 1, 'walking', [[]], [path]);
    setTravelTimes('folder-sample', 1, 'driving', [null], [null]);
    expect(folderOf('folder-sample').itinerary).toMatchObject({
      travel: { walking: [[]], driving: [null] },
      routePaths: { walking: [path], driving: [null] },
    });
  });

  it('숙소를 지정하면 같은 장소는 목록에서 빠지고 일정이 무효화되며, 해제할 수 있다', () => {
    const { setItinerary, setLodging } = usePlaceStore.getState();
    const hotel = folderOf('folder-sample').places[0];
    setItinerary('folder-sample', itinerary);
    setLodging('folder-sample', hotel);
    let folder = folderOf('folder-sample');
    expect(folder.lodging).toEqual(hotel);
    expect(folder.places.some((p) => p.id === hotel.id)).toBe(false);
    expect(folder.itinerary).toBeNull();

    setLodging('folder-sample', null);
    folder = folderOf('folder-sample');
    expect(folder.lodging).toBeNull();
    expect(folder.places).toHaveLength(5);
  });

  it('숙소와 같은 장소는 담기지 않는다', () => {
    const { setLodging, addPlaceToFolder } = usePlaceStore.getState();
    setLodging('folder-sample', place);
    addPlaceToFolder('folder-sample', place);
    expect(folderOf('folder-sample').places.some((p) => p.id === place.id)).toBe(false);
  });

  it('이동 수단을 바꾼다', () => {
    usePlaceStore.getState().setTravelMode('driving');
    expect(usePlaceStore.getState().travelMode).toBe('driving');
  });

  it('장소를 지우면 일정이 무효화된다', () => {
    const { setItinerary, removePlaceFromFolder } = usePlaceStore.getState();
    setItinerary('folder-sample', itinerary);
    removePlaceFromFolder('folder-sample', 'p1');
    const folder = folderOf('folder-sample');
    expect(folder.places.some((p) => p.id === 'p1')).toBe(false);
    expect(folder.itinerary).toBeNull();
  });
});
