export interface Place {
  id: string;
  name: string;
  category: string;
  lat: number;
  lng: number;
  address?: string;
}

export interface ItineraryDay {
  day: number;
  placeIds: string[];
  /** 앞 장소 → 다음 장소 직선 거리(km). 길이는 placeIds.length - 1 */
  legKm: number[];
  totalKm: number;
  theme?: string;
  tips?: string[];
}

export type ItinerarySourceType = 'local' | 'ai';

export interface Itinerary {
  dayCount: number;
  days: ItineraryDay[];
  source: ItinerarySourceType;
  summary?: string;
  createdAt: number;
}

export interface Folder {
  id: string;
  name: string;
  country: string;
  places: Place[];
  /** 마지막으로 만든 일정. 장소가 바뀌면 null로 무효화 */
  itinerary: Itinerary | null;
}
