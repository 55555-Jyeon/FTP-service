import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { TravelModeType } from '../lib/googleMaps';
import type { DayRoutePathType, DayTravelType, Folder, Itinerary, Place, RoutedModeType, TripInfo } from '../types';

export type { Folder, Place } from '../types';

interface PlaceStore {
  folders: Folder[];
  createTrip: (name: string, country: string, trip: TripInfo) => string;
  /** 여행 구간·날짜·항공편 저장. 일정에 영향을 주는 값이 바뀌면 일정은 무효화 */
  setTrip: (id: string, trip: TripInfo, labels?: { name?: string; country?: string }) => void;
  renameFolder: (id: string, name: string, country: string) => void;
  removeFolder: (id: string) => void;
  addPlaceToFolder: (folderId: string, place: Place) => void;
  removePlaceFromFolder: (folderId: string, placeId: string) => void;
  /** 숙소 지정·해제. 저장된 장소 중 같은 곳이면 장소 목록에서 빼고, 일정은 무효화 */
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

/** 바뀌면 일정을 다시 짜야 하는 값 (편명은 메모용이라 제외) */
const SCHEDULE_KEYS = [
  'originCode',
  'destinationCode',
  'startDate',
  'endDate',
  'arrivalTime',
  'departureTime',
] as const;

const changesSchedule = (before: TripInfo | undefined, after: TripInfo) =>
  SCHEDULE_KEYS.some((key) => (before?.[key] ?? '') !== (after[key] ?? ''));

let idSeq = 0;
const createId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(idSeq++).toString(36)}`;

const updateFolder = (folders: Folder[], id: string, update: (folder: Folder) => Folder) =>
  folders.map((folder) => (folder.id === id ? update(folder) : folder));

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

export const usePlaceStore = create<PlaceStore>()(
  persist(
    (set) => ({
      folders: [],

      createTrip: (name, country, trip) => {
        const id = createId('folder');
        set((state) => ({
          folders: [...state.folders, { id, name, country, trip, places: [], itinerary: null }],
        }));
        return id;
      },

      setTrip: (id, trip, labels) =>
        set((state) => ({
          folders: updateFolder(state.folders, id, (folder) => ({
            ...folder,
            ...labels,
            trip,
            itinerary: changesSchedule(folder.trip, trip) ? null : folder.itinerary,
          })),
        })),

      renameFolder: (id, name, country) =>
        set((state) => ({
          folders: updateFolder(state.folders, id, (folder) => ({ ...folder, name, country })),
        })),

      removeFolder: (id) => set((state) => ({ folders: state.folders.filter((folder) => folder.id !== id) })),

      addPlaceToFolder: (folderId, place) =>
        set((state) => ({
          folders: updateFolder(state.folders, folderId, (folder) =>
            folder.places.some((saved) => saved.id === place.id) || folder.lodging?.id === place.id
              ? folder
              : { ...folder, places: [...folder.places, place], itinerary: null },
          ),
        })),

      removePlaceFromFolder: (folderId, placeId) =>
        set((state) => ({
          folders: updateFolder(state.folders, folderId, (folder) => ({
            ...folder,
            places: folder.places.filter((place) => place.id !== placeId),
            itinerary: null,
          })),
        })),

      setLodging: (folderId, lodging) =>
        set((state) => ({
          folders: updateFolder(state.folders, folderId, (folder) => ({
            ...folder,
            lodging,
            places: lodging ? folder.places.filter((p) => p.id !== lodging.id) : folder.places,
            itinerary: null,
          })),
        })),

      setItinerary: (folderId, itinerary) =>
        set((state) => ({
          folders: updateFolder(state.folders, folderId, (folder) => ({ ...folder, itinerary })),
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
        folders: state.folders,
        travelMode: state.travelMode,
      }),
    },
  ),
);
