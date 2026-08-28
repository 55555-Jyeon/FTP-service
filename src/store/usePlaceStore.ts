import { create } from 'zustand';

export interface Place {
  id: string;
  name: string;
  category: string;
  lat: number;
  lng: number;
  address?: string;
}

export interface Folder {
  id: string;
  name: string; // e.g. "도쿄 - 시부야", "파리 - 1구"
  country: string;
  places: Place[];
}

interface PlaceStore {
  folders: Folder[];
  selectedFolderId: string | null;
  addFolder: (name: string, country: string) => void;
  selectFolder: (id: string) => void;
  addPlaceToFolder: (folderId: string, place: Place) => void;
}

export const usePlaceStore = create<PlaceStore>((set) => ({
  folders: [
    {
      id: 'folder-1',
      name: '도쿄 - 시부야 & 신주쿠',
      country: '일본',
      places: [
        { id: 'p1', name: '시부야 스카이', category: '전망대', lat: 35.6585, lng: 139.7013 },
        { id: 'p2', name: '이치란 라멘 시부야점', category: '음식점', lat: 35.6602, lng: 139.7005 },
        { id: 'p3', name: '신주쿠 교엔', category: '공원', lat: 35.6852, lng: 139.7101 },
      ],
    },
  ],
  selectedFolderId: 'folder-1',
  addFolder: (name, country) =>
    set((state) => ({
      folders: [
        ...state.folders,
        { id: `folder-${Date.now()}`, name, country, places: [] },
      ],
    })),
  selectFolder: (id) => set({ selectedFolderId: id }),
  addPlaceToFolder: (folderId, place) =>
    set((state) => ({
      folders: state.folders.map((f) =>
        f.id === folderId ? { ...f, places: [...f.places, place] } : f
      ),
    })),
}));
