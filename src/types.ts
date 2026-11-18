export interface Place {
  id: string;
  name: string;
  category: string;
  lat: number;
  lng: number;
  address?: string;
  /** 표시 이름(name)이 한국어·영어로 바뀐 경우의 현지어 원래 이름 */
  localName?: string;
}

export interface ItineraryDay {
  day: number;
  placeIds: string[];
  /** 앞 장소 → 다음 장소 직선 거리(km). 길이는 placeIds.length - 1 */
  legKm: number[];
  /** 숙소 → 첫 장소 직선 거리(km). 숙소가 있을 때만 */
  fromLodgingKm?: number;
  /** 마지막 장소 → 숙소 직선 거리(km). 숙소가 있을 때만 */
  toLodgingKm?: number;
  /** 하루 총 직선 거리 (숙소 왕복 포함) */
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
  /** 일정을 만들 때 쓴 숙소. 있으면 매일 숙소 왕복이고, 이동 시간 구간도 숙소 → … → 숙소 순서 */
  lodging?: Place;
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
  /** 숙소. 매일 출발·도착점 (이전 저장 데이터에는 없을 수 있음) */
  lodging?: Place | null;
  /** 마지막으로 만든 일정. 장소·숙소가 바뀌면 null로 무효화 */
  itinerary: Itinerary | null;
}
