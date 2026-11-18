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

/** 실제 이동 시간을 받을 수 있는 이동 수단 (대중교통은 지원 안 함) */
export type RoutedModeType = 'walking' | 'driving';

export interface TravelLeg {
  durationSec: number;
  distanceM: number;
}

/** 일자별 구간 이동 정보. 경로를 못 찾은 날은 null */
export type DayTravelType = TravelLeg[] | null;

/** 하루 도로 경로 선 [위도, 경도] 목록. 못 받은 날은 null */
export type DayRoutePathType = [number, number][] | null;

export interface Itinerary {
  dayCount: number;
  days: ItineraryDay[];
  source: ItinerarySourceType;
  summary?: string;
  createdAt: number;
  /** 이동 수단별 실제 이동 시간 (받아 온 것만) */
  travel?: Partial<Record<RoutedModeType, DayTravelType[]>>;
  /** 이동 수단별 도로 경로 선 (받아 온 것만) */
  routePaths?: Partial<Record<RoutedModeType, DayRoutePathType[]>>;
}

export interface Folder {
  id: string;
  name: string;
  country: string;
  places: Place[];
  /** 마지막으로 만든 일정. 장소가 바뀌면 null로 무효화 */
  itinerary: Itinerary | null;
}
