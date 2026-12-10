import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDraftStore } from './useDraftStore';
import { usePlaceStore } from './usePlaceStore';
import * as draft from '../lib/draft';
import type { TripInfo } from '../types';

const trip: TripInfo = { originCode: 'ICN', destinationCode: 'HND', startDate: '2027-03-14', endDate: '2027-03-16' };
const place = { id: 'a', name: 'A', category: '관광지', lat: 35.68, lng: 139.76 };
const initial = usePlaceStore.getState();

const folderOf = (id: string) => usePlaceStore.getState().folders.find((f) => f.id === id)!;
const create = () => usePlaceStore.getState().createTrip('도쿄', '일본', trip, '먹방');

beforeEach(() => {
  usePlaceStore.setState({ ...initial, folders: [] }, true);
  useDraftStore.setState({ jobs: {} });
  vi.spyOn(draft, 'requestDraft').mockResolvedValue({ status: 'ok', suggestions: [] });
  vi.spyOn(draft, 'resolveSuggestions').mockResolvedValue({ places: [place], spares: [], missed: 2 });
});
afterEach(() => vi.restoreAllMocks());

describe('useDraftStore', () => {
  it('초안을 받아 반영하고, 확인 못 한 곳 수를 알려 준다', async () => {
    const id = create();
    await useDraftStore.getState().start(id);
    expect(draft.requestDraft).toHaveBeenCalledWith(
      expect.objectContaining({ city: '도쿄', concept: '먹방', days: 3, count: 12 }),
      expect.anything(),
    );
    expect(folderOf(id).places).toMatchObject([{ id: 'a' }]);
    expect(useDraftStore.getState().jobs[id]).toMatchObject({ status: 'done' });
    expect(useDraftStore.getState().jobs[id].message).toContain('2곳');
  });

  it('AI가 연결되지 않았으면 안내하고 그대로 둔다', async () => {
    vi.mocked(draft.requestDraft).mockResolvedValue({ status: 'not-configured' });
    const id = create();
    await useDraftStore.getState().start(id);
    expect(useDraftStore.getState().jobs[id].status).toBe('error');
    expect(folderOf(id).places).toEqual([]);
  });

  it('확인된 곳이 없으면 오류', async () => {
    vi.mocked(draft.resolveSuggestions).mockResolvedValue({ places: [], spares: [], missed: 5 });
    const id = create();
    await useDraftStore.getState().start(id);
    expect(useDraftStore.getState().jobs[id].status).toBe('error');
  });

  it('만드는 중에 화면을 벗어나면 저장하지 않는다', async () => {
    const id = create();
    const running = useDraftStore.getState().start(id);
    useDraftStore.getState().cancelExcept(null);
    await running;
    expect(folderOf(id).places).toEqual([]);
    expect(useDraftStore.getState().jobs[id]).toBeUndefined();
  });
});
