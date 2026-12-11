import { beforeEach, describe, expect, it } from 'vitest';
import { dropAirportWalking, usePlaceStore } from './usePlaceStore';
import type { Folder, Itinerary, Place, TripInfo } from '../types';

const initial = usePlaceStore.getState();
const place: Place = { id: 'x1', name: '테스트', category: '기타', lat: 1, lng: 2 };
const itinerary: Itinerary = { dayCount: 1, days: [], source: 'local', createdAt: 1 };

const folderOf = (id: string) => usePlaceStore.getState().folders.find((f) => f.id === id)!;

const spot = (id: string): Place => ({ id, name: id, category: '관광지', lat: 35.6, lng: 139.7 });
const sample: Folder = {
  id: 'folder-sample',
  name: '도쿄',
  country: '일본',
  itinerary: null,
  places: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'].map(spot),
};
const trip: TripInfo = { originCode: 'ICN', destinationCode: 'NRT', startDate: '2027-03-14', endDate: '2027-03-16' };

beforeEach(() => {
  usePlaceStore.setState({ ...initial, folders: [sample] }, true);
});

describe('usePlaceStore', () => {
  it('처음에는 비어 있고, 여행을 만들고 지울 수 있다', () => {
    expect(initial.folders).toEqual([]);
    const id = usePlaceStore.getState().createTrip('오사카', '일본', trip);
    expect(folderOf(id)).toMatchObject({ name: '오사카', country: '일본', trip, places: [], itinerary: null });

    usePlaceStore.getState().removeFolder(id);
    expect(usePlaceStore.getState().folders.map((f) => f.id)).toEqual(['folder-sample']);
  });

  it('구간·날짜가 바뀌면 일정을 지우고, 편명만 바뀌면 남기고, 항공 시각이 바뀌면 다시 계산한다', () => {
    const { setTrip, setItinerary } = usePlaceStore.getState();
    setTrip('folder-sample', trip);
    setItinerary('folder-sample', itinerary);
    setTrip('folder-sample', { ...trip, outboundFlight: 'KE703' });
    expect(folderOf('folder-sample').itinerary).toEqual(itinerary);

    setTrip('folder-sample', { ...trip, arrivalTime: '13:00' });
    expect(folderOf('folder-sample').itinerary?.days).toHaveLength(3);

    setTrip('folder-sample', { ...trip, endDate: '2027-03-17' }, { name: '새 이름' });
    expect(folderOf('folder-sample')).toMatchObject({ name: '새 이름', itinerary: null });
  });

  it('이름을 바꾼다', () => {
    usePlaceStore.getState().renameFolder('folder-sample', '도쿄', '日本');
    expect(folderOf('folder-sample')).toMatchObject({ name: '도쿄', country: '日本' });
  });

  it('장소를 담으면 일정을 다시 계산하고, 같은 장소는 중복으로 담기지 않는다', () => {
    const { setItinerary, addPlaceToFolder } = usePlaceStore.getState();
    setItinerary('folder-sample', itinerary);
    addPlaceToFolder('folder-sample', place);
    addPlaceToFolder('folder-sample', place);
    const folder = folderOf('folder-sample');
    expect(folder.places.filter((p) => p.id === 'x1')).toHaveLength(1);
    expect(folder.itinerary?.days.flatMap((d) => d.placeIds)).toContain('x1');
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

  it('숙소를 지정하면 같은 장소는 목록에서 빠지고 일정을 다시 계산하며, 해제할 수 있다', () => {
    const { setItinerary, setLodging } = usePlaceStore.getState();
    const hotel = folderOf('folder-sample').places[0];
    setItinerary('folder-sample', itinerary);
    setLodging('folder-sample', hotel);
    let folder = folderOf('folder-sample');
    expect(folder.lodging).toEqual(hotel);
    expect(folder.places.some((p) => p.id === hotel.id)).toBe(false);
    expect(folder.itinerary?.lodging).toEqual(hotel);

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

  it('장소를 빼면 뺀 곳에 남고 일정을 다시 계산한다', () => {
    const { setItinerary, removePlaceFromFolder } = usePlaceStore.getState();
    setItinerary('folder-sample', itinerary);
    removePlaceFromFolder('folder-sample', 'p1');
    const folder = folderOf('folder-sample');
    expect(folder.places.some((p) => p.id === 'p1')).toBe(false);
    expect(folder.excluded?.map((p) => p.id)).toEqual(['p1']);
    expect(folder.itinerary?.days.flatMap((d) => d.placeIds)).not.toContain('p1');
  });
});

describe('dropAirportWalking', () => {
  const day = { day: 1, placeIds: ['p1'], legKm: [], totalKm: 0 };
  const travel = { walking: [null], driving: [null] };

  it('공항 구간이 있는 일정만 도보 시간·경로를 지운다', () => {
    const airport = { ...spot('airport-HND'), category: '공항' };
    const withAirport = { ...sample, itinerary: { ...itinerary, days: [{ ...day, start: airport }], travel } };
    const without = { ...sample, itinerary: { ...itinerary, days: [day], travel } };
    const [changed, kept] = dropAirportWalking([withAirport, without]);
    expect(changed.itinerary?.travel).toEqual({ driving: [null] });
    expect(kept).toBe(without);
  });
});

describe('AI 초안 다듬기', () => {
  const ai = (id: string, category = '관광지'): Place => ({ ...spot(id), category });
  const start = () => {
    const id = usePlaceStore.getState().createTrip('도쿄', '일본', trip, '먹방');
    usePlaceStore.getState().applyDraft(id, { places: [ai('a'), ai('b')], spares: [ai('c'), ai('d', '음식점')] });
    return id;
  };
  const ids = (places?: Place[]) => places?.map((p) => p.id);

  it('초안을 반영하면 일정이 생기고 AI가 넣은 곳은 고정이 아니다', () => {
    const folder = folderOf(start());
    expect(folder).toMatchObject({ concept: '먹방', places: [{ pinned: false }, { pinned: false }] });
    expect(folder.itinerary?.days).toHaveLength(3);
  });

  it('다시 추천하면 꼭 가는 곳은 남고 뺀 곳은 돌아오지 않는다', () => {
    const id = start();
    const { togglePinned, removePlaceFromFolder, applyDraft } = usePlaceStore.getState();
    togglePinned(id, 'a');
    removePlaceFromFolder(id, 'b');
    applyDraft(id, { places: [ai('b'), ai('e'), ai('a')], spares: [] });
    expect(ids(folderOf(id).places)).toEqual(['a', 'e']);
  });

  it('지도 ID가 달라도 이름이 같고 가까우면 다시 담지 않는다', () => {
    const id = start();
    const { togglePinned, removePlaceFromFolder, applyDraft } = usePlaceStore.getState();
    togglePinned(id, 'a'); // 꼭 가는 곳
    removePlaceFromFolder(id, 'b'); // 뺀 곳
    const copy = (newId: string, name: string, extra: Partial<Place> = {}): Place => ({ ...ai(newId), name, ...extra });
    applyDraft(id, {
      places: [
        copy('a2', ' A ', { lat: 35.601 }), // 110m 거리, 띄어쓰기·대소문자만 다름
        copy('b2', '비', { localName: 'b' }), // 현지어 이름이 같음
        copy('far', 'a', { lat: 35.7 }), // 이름은 같지만 11km 떨어진 다른 곳
        copy('e', 'e'),
        copy('e2', 'e'), // 추천 안에서 겹침
      ],
      spares: [copy('e3', 'e'), copy('f', 'f')],
    });
    expect(ids(folderOf(id).places)).toEqual(['a', 'far', 'e']);
    expect(ids(folderOf(id).spares)).toEqual(['f']);
  });

  it('손으로 옮긴 순서는 장소를 빼거나 다시 추천해도 남는다', () => {
    const id = start();
    const state = usePlaceStore.getState();
    state.togglePinned(id, 'a');
    state.togglePinned(id, 'b');
    state.movePlaceInPlan(id, 'b', 3, 0);
    const day3 = () => folderOf(id).itinerary!.days[2].placeIds;
    expect(day3()).toContain('b');

    state.applyDraft(id, { places: [ai('e')], spares: [] });
    expect(folderOf(id).itinerary?.manual).toBe(true);
    expect(day3()).toContain('b');

    state.removePlaceFromFolder(id, 'e');
    expect(day3()).toContain('b');
  });

  it('빈자리는 같은 분류의 예비 후보로 채우고, 뺀 곳은 되살릴 수 있다', () => {
    const id = start();
    const { removePlaceFromFolder, fillFromSpare, restorePlace } = usePlaceStore.getState();
    removePlaceFromFolder(id, 'a');
    expect(usePlaceStore.getState().lastRemoved).toEqual({ folderId: id, category: '관광지' });
    fillFromSpare(id, '음식점');
    expect(ids(folderOf(id).places)).toEqual(['b', 'd']);
    expect(ids(folderOf(id).spares)).toEqual(['c']);

    restorePlace(id, 'a');
    expect(folderOf(id).places.at(-1)).toMatchObject({ id: 'a', pinned: true });
    expect(folderOf(id).excluded).toEqual([]);
  });

  it('모두 빼면 일정이 비워진다', () => {
    const id = start();
    usePlaceStore.getState().removePlaceFromFolder(id, 'a');
    usePlaceStore.getState().removePlaceFromFolder(id, 'b');
    expect(folderOf(id).itinerary).toBeNull();
  });
});

describe('대중교통 시간 입력', () => {
  it('구간별로 저장하고 null이면 지운다', () => {
    const trip = { originCode: 'ICN', destinationCode: 'HND', startDate: '2027-03-14', endDate: '2027-03-16' };
    const id = usePlaceStore.getState().createTrip('도쿄', '일본', trip);
    const saved = () => usePlaceStore.getState().folders.find((f) => f.id === id)?.transitMinutes;

    usePlaceStore.getState().setTransitMinutes(id, 'a>b', 20);
    usePlaceStore.getState().setTransitMinutes(id, 'b>c', 35);
    expect(saved()).toEqual({ 'a>b': 20, 'b>c': 35 });

    usePlaceStore.getState().setTransitMinutes(id, 'a>b', null);
    expect(saved()).toEqual({ 'b>c': 35 });
  });
});

describe('setTransitMinutes의 노선', () => {
  const reset = () =>
    usePlaceStore.setState({ folders: [{ id: 'f', name: '도쿄', country: '일본', places: [], itinerary: null }] });
  const folder = () => usePlaceStore.getState().folders[0];

  it('자동으로 불러온 노선을 저장하고, 직접 고치면 지운다', () => {
    reset();
    usePlaceStore.getState().setTransitMinutes('f', 'a>b', 26, { from: 'a', lines: ['H'] });
    expect(folder().transitLines).toEqual({ 'a>b': { from: 'a', lines: ['H'] } });

    usePlaceStore.getState().setTransitMinutes('f', 'a>b', 30);
    expect(folder().transitMinutes).toEqual({ 'a>b': 30 });
    expect(folder().transitLines).toEqual({});
  });
});
