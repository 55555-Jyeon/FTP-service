import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { TravelModeType } from '../lib/googleMaps';
import type { DayRoutePathType, DayTravelType, Folder, Itinerary, Place, RoutedModeType } from '../types';

export type { Folder, Place } from '../types';

interface PlaceStore {
  folders: Folder[];
  selectedFolderId: string | null;
  addFolder: (name: string, country: string) => string;
  renameFolder: (id: string, name: string, country: string) => void;
  removeFolder: (id: string) => void;
  selectFolder: (id: string) => void;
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

const SAMPLE_FOLDER: Folder = {
  id: 'folder-sample',
  name: '도쿄 - 시부야 & 신주쿠',
  country: '일본',
  itinerary: null,
  places: [
    { id: 'p1', name: '시부야 스카이', category: '전망대', lat: 35.6585, lng: 139.7013 },
    { id: 'p2', name: '이치란 라멘 시부야점', category: '음식점', lat: 35.6602, lng: 139.7005 },
    { id: 'p3', name: '신주쿠 교엔', category: '공원', lat: 35.6852, lng: 139.7101 },
    { id: 'p4', name: '메이지 신궁', category: '관광지', lat: 35.6764, lng: 139.6993 },
    { id: 'p5', name: '하라주쿠 다케시타 거리', category: '쇼핑', lat: 35.6716, lng: 139.7031 },
    { id: 'p6', name: '도쿄도청 전망대', category: '전망대', lat: 35.6896, lng: 139.6917 },
  ],
};

let idSeq = 0;
const createId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(idSeq++).toString(36)}`;

const updateFolder = (folders: Folder[], id: string, update: (folder: Folder) => Folder) =>
  folders.map((folder) => (folder.id === id ? update(folder) : folder));

export const usePlaceStore = create<PlaceStore>()(
  persist(
    (set) => ({
      folders: [SAMPLE_FOLDER],
      selectedFolderId: SAMPLE_FOLDER.id,

      addFolder: (name, country) => {
        const id = createId('folder');
        set((state) => ({
          folders: [...state.folders, { id, name, country, places: [], itinerary: null }],
          selectedFolderId: id,
        }));
        return id;
      },

      renameFolder: (id, name, country) =>
        set((state) => ({
          folders: updateFolder(state.folders, id, (folder) => ({ ...folder, name, country })),
        })),

      removeFolder: (id) =>
        set((state) => {
          const folders = state.folders.filter((folder) => folder.id !== id);
          const selectedFolderId =
            state.selectedFolderId === id ? (folders[0]?.id ?? null) : state.selectedFolderId;
          return { folders, selectedFolderId };
        }),

      selectFolder: (id) => set({ selectedFolderId: id }),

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
      version: 1,
      partialize: (state) => ({
        folders: state.folders,
        selectedFolderId: state.selectedFolderId,
        travelMode: state.travelMode,
      }),
    },
  ),
);
