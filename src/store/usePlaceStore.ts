import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { TravelModeType } from '../lib/googleMaps';
import { movePlace } from '../lib/manualPlan';
import { planItinerary, reroute } from '../lib/reroute';
import { tripDayCount } from '../lib/trip';
import { isSamePlace } from '../lib/samePlace';
import type { DayRoutePathType, DayTravelType, Folder, Itinerary, Place, RoutedModeType, TripInfo } from '../types';

export type { Folder, Place } from '../types';

interface PlaceStore {
  folders: Folder[];
  /** 함께 짜는 여행. 계정에서 받아 오므로 브라우저에 저장하지 않는다 */
  sharedIds: string[];
  /** 지금은 볼 수만 있는 여행. 수정 동작을 무시한다 */
  readOnlyIds: string[];
  createTrip: (name: string, country: string, trip: TripInfo, concept?: string) => string;
  /** 여행 구간·날짜·항공편 저장. 구간·날짜가 바뀌면 일정을 지우고, 항공 시각이 바뀌면 다시 계산 */
  setTrip: (id: string, trip: TripInfo, labels?: { name?: string; country?: string }) => void;
  renameFolder: (id: string, name: string, country: string) => void;
  removeFolder: (id: string) => void;
  addPlaceToFolder: (folderId: string, place: Place) => void;
  removePlaceFromFolder: (folderId: string, placeId: string) => void;
  /** [꼭 가기] 켜고 끄기 */
  togglePinned: (folderId: string, placeId: string) => void;
  /** 뺀 곳을 꼭 가는 곳으로 되살린다 */
  restorePlace: (folderId: string, placeId: string) => void;
  /** 예비 후보 하나를 일정에 넣는다. 같은 분류를 우선한다 */
  fillFromSpare: (folderId: string, category: string) => void;
  /** AI 초안 반영. 꼭 가는 곳은 두고 나머지를 바꾼 뒤 일정을 짠다 */
  applyDraft: (folderId: string, draft: { places: Place[]; spares: Place[] }) => void;
  setConcept: (folderId: string, concept: string) => void;
  /** 일정에서 장소를 toDay의 toIndex 자리로 옮긴다 */
  movePlaceInPlan: (folderId: string, placeId: string, toDay: number, toIndex: number) => void;
  /** 구간의 대중교통 시간 저장. null이면 지운다. 노선은 자동으로 불러온 때만 넘긴다 */
  setTransitMinutes: (
    folderId: string,
    key: string,
    minutes: number | null,
    route?: { from: string; lines: string[] },
  ) => void;
  /** 방금 뺀 곳 (빈자리 채우기 안내용, 저장하지 않음) */
  lastRemoved: { folderId: string; category: string } | null;
  /** 숙소 지정·해제. 저장된 장소 중 같은 곳이면 장소 목록에서 뺀다 */
  setLodging: (folderId: string, lodging: Place | null) => void;
  setItinerary: (folderId: string, itinerary: Itinerary | null) => void;
  /** 받아 온 이동 시간·도로 경로를 저장. 그 사이 일정이 바뀌었으면(createdAt 불일치) 버린다 */
  setTravelTimes: (
    folderId: string,
    createdAt: number,
    mode: RoutedModeType,
    days: DayTravelType[],
    paths: DayRoutePathType[],
  ) => void;
  /** 일정 화면과 지도가 함께 쓰는 이동 수단 */
  travelMode: TravelModeType;
  setTravelMode: (mode: TravelModeType) => void;
}

/** 바뀌면 일정을 지우는 값과 다시 계산하는 값 (편명은 메모용이라 제외) */
const RESET_KEYS = ['originCode', 'destinationCode', 'startDate', 'endDate'] as const;
const REROUTE_KEYS = ['arrivalTime', 'departureTime'] as const;

const differs = (keys: readonly (keyof TripInfo)[], before: TripInfo | undefined, after: TripInfo) =>
  keys.some((key) => (before?.[key] ?? '') !== (after[key] ?? ''));

function applyTrip(folder: Folder, trip: TripInfo): Folder {
  const next = { ...folder, trip };
  // 도착지가 바뀌면 이전 도시의 후보·뺀 곳은 버린다
  if (folder.trip && folder.trip.destinationCode !== trip.destinationCode) {
    next.spares = [];
    next.excluded = [];
  }
  if (differs(RESET_KEYS, folder.trip, trip)) return { ...next, itinerary: null };
  return differs(REROUTE_KEYS, folder.trip, trip) ? reroute(next) : next;
}

const without = (places: Place[] | undefined, id: string) => (places ?? []).filter((p) => p.id !== id);

let idSeq = 0;
const createId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(idSeq++).toString(36)}`;

const updateFolder = (folders: Folder[], id: string, update: (folder: Folder) => Folder) =>
  folders.map((folder) => (folder.id === id ? update(folder) : folder));

/** 볼 수만 있는 여행은 그대로 둔다. 받아 온 이동 시간 저장(setTravelTimes)은 수정이 아니라 쓰지 않는다 */
const editFolder = (
  state: { folders: Folder[]; readOnlyIds: string[] },
  id: string,
  update: (folder: Folder) => Folder,
) => (state.readOnlyIds.includes(id) ? state.folders : updateFolder(state.folders, id, update));

/** 버전 1은 공항 구간도 도보로 받았다. 그런 일정의 도보 시간·경로를 지워 다시 받게 한다 */
export function dropAirportWalking(folders: Folder[]): Folder[] {
  return folders.map((folder) => {
    const { itinerary } = folder;
    const hasAirport = itinerary?.days.some((d) => d.start?.category === '공항' || d.end?.category === '공항');
    if (!itinerary || !hasAirport) return folder;
    const { walking: _time, ...travel } = itinerary.travel ?? {};
    const { walking: _path, ...routePaths } = itinerary.routePaths ?? {};
    return { ...folder, itinerary: { ...itinerary, travel, routePaths } };
  });
}

/** 이 여행을 지금 고칠 수 있는지 */
export const usePlaceStore = create<PlaceStore>()(
  persist(
    (set) => ({
      folders: [],
      sharedIds: [],
      readOnlyIds: [],

      createTrip: (name, country, trip, concept) => {
        const id = createId('folder');
        const folder: Folder = { id, name, country, trip, places: [], itinerary: null };
        set((state) => ({ folders: [...state.folders, concept ? { ...folder, concept } : folder] }));
        return id;
      },

      setTrip: (id, trip, labels) =>
        set((state) => ({
          folders: editFolder(state, id, (folder) => applyTrip({ ...folder, ...labels }, trip)),
        })),

      renameFolder: (id, name, country) =>
        set((state) => ({
          folders: editFolder(state, id, (folder) => ({ ...folder, name, country })),
        })),

      removeFolder: (id) =>
        set((state) =>
          state.readOnlyIds.includes(id) ? {} : { folders: state.folders.filter((folder) => folder.id !== id) },
        ),

      addPlaceToFolder: (folderId, place) =>
        set((state) => ({
          folders: editFolder(state, folderId, (folder) =>
            folder.places.some((saved) => saved.id === place.id) || folder.lodging?.id === place.id
              ? folder
              : reroute({
                  ...folder,
                  places: [...folder.places, place],
                  ...(folder.spares ? { spares: without(folder.spares, place.id) } : {}),
                  ...(folder.excluded ? { excluded: without(folder.excluded, place.id) } : {}),
                }),
          ),
        })),

      removePlaceFromFolder: (folderId, placeId) =>
        set((state) => {
          const removed = state.folders.find((f) => f.id === folderId)?.places.find((p) => p.id === placeId);
          if (!removed) return {};
          const { pinned: _pinned, ...place } = removed;
          return {
            lastRemoved: { folderId, category: removed.category },
            folders: editFolder(state, folderId, (folder) =>
              reroute({
                ...folder,
                places: without(folder.places, placeId),
                excluded: [...without(folder.excluded, placeId), place],
              }),
            ),
          };
        }),

      togglePinned: (folderId, placeId) =>
        set((state) => ({
          folders: editFolder(state, folderId, (folder) => ({
            ...folder,
            places: folder.places.map((p) => (p.id === placeId ? { ...p, pinned: p.pinned === false } : p)),
          })),
        })),

      restorePlace: (folderId, placeId) =>
        set((state) => ({
          folders: editFolder(state, folderId, (folder) => {
            const place = folder.excluded?.find((p) => p.id === placeId);
            if (!place) return folder;
            return reroute({
              ...folder,
              places: [...folder.places, { ...place, pinned: true }],
              excluded: without(folder.excluded, placeId),
            });
          }),
        })),

      fillFromSpare: (folderId, category) =>
        set((state) => ({
          lastRemoved: null,
          folders: editFolder(state, folderId, (folder) => {
            const spare = folder.spares?.find((p) => p.category === category) ?? folder.spares?.[0];
            if (!spare) return folder;
            return reroute({
              ...folder,
              places: [...folder.places, { ...spare, pinned: false }],
              spares: without(folder.spares, spare.id),
            });
          }),
        })),

      applyDraft: (folderId, draft) =>
        set((state) => ({
          lastRemoved: null,
          folders: editFolder(state, folderId, (folder) => {
            const kept = folder.places.filter((p) => p.pinned !== false);
            // 이미 담았거나 뺀 곳, 숙소, 추천 안에서 겹치는 곳은 건너뛴다
            const taken = [...kept, ...(folder.excluded ?? []), ...(folder.lodging ? [folder.lodging] : [])];
            const takeNew = (candidates: Place[]) =>
              candidates.filter((p) => {
                if (taken.some((other) => isSamePlace(other, p))) return false;
                taken.push(p);
                return true;
              });
            const added = takeNew(draft.places).map((p) => ({ ...p, pinned: false }));
            const next = {
              ...folder,
              places: [...kept, ...added],
              spares: takeNew(draft.spares),
            };
            if (next.itinerary?.manual) return reroute(next);
            const days = next.trip ? tripDayCount(next.trip.startDate, next.trip.endDate) : 1;
            return { ...next, itinerary: planItinerary(next, days) };
          }),
        })),

      movePlaceInPlan: (folderId, placeId, toDay, toIndex) =>
        set((state) => ({
          folders: editFolder(state, folderId, (folder) => movePlace(folder, placeId, toDay, toIndex)),
        })),

      setConcept: (folderId, concept) =>
        set((state) => ({
          folders: editFolder(state, folderId, (folder) => ({ ...folder, concept })),
        })),

      setTransitMinutes: (folderId, key, minutes, route) =>
        set((state) => ({
          folders: editFolder(state, folderId, (folder) => {
            const { [key]: _old, ...rest } = folder.transitMinutes ?? {};
            const { [key]: _oldRoute, ...lines } = folder.transitLines ?? {};
            return {
              ...folder,
              transitMinutes: minutes === null ? rest : { ...rest, [key]: minutes },
              transitLines: minutes !== null && route ? { ...lines, [key]: route } : lines,
            };
          }),
        })),

      lastRemoved: null,

      setLodging: (folderId, lodging) =>
        set((state) => ({
          folders: editFolder(state, folderId, (folder) =>
            reroute({
              ...folder,
              lodging,
              places: lodging ? without(folder.places, lodging.id) : folder.places,
              ...(lodging && folder.spares ? { spares: without(folder.spares, lodging.id) } : {}),
            }),
          ),
        })),

      setItinerary: (folderId, itinerary) =>
        set((state) => ({
          folders: editFolder(state, folderId, (folder) => ({ ...folder, itinerary })),
        })),

      setTravelTimes: (folderId, createdAt, mode, days, paths) =>
        set((state) => ({
          folders: updateFolder(state.folders, folderId, (folder) =>
            folder.itinerary?.createdAt === createdAt
              ? {
                  ...folder,
                  itinerary: {
                    ...folder.itinerary,
                    travel: { ...folder.itinerary.travel, [mode]: days },
                    routePaths: { ...folder.itinerary.routePaths, [mode]: paths },
                  },
                }
              : folder,
          ),
        })),

      travelMode: 'walking',
      setTravelMode: (travelMode) => set({ travelMode }),
    }),
    {
      name: 'ftp-service:places',
      version: 2,
      migrate: (persisted) => {
        const state = persisted as PlaceStore;
        return { ...state, folders: dropAirportWalking(state.folders ?? []) };
      },
      partialize: (state) => ({
        folders: state.folders.filter((f) => !state.sharedIds.includes(f.id)),
        travelMode: state.travelMode,
      }),
    },
  ),
);

/** 이 여행을 지금 고칠 수 있는지 */
export const useCanEdit = (folderId: string) => usePlaceStore((s) => !s.readOnlyIds.includes(folderId));
