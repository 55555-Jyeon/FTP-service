import type { SlotType } from './lib/slots';

export interface Place {
  id: string;
  name: string;
  category: string;
  lat: number;
  lng: number;
  address?: string;
  /** 표시 이름(name)이 한국어·영어로 바뀐 경우의 현지어 원래 이름 */
  localName?: string;
  /** false면 AI가 골라 넣은 곳이라 다시 추천 때 바뀔 수 있다. 없거나 true면 꼭 가는 곳 */
  pinned?: boolean;
  /** AI가 추천한 이유 한 줄 */
  note?: string;
  /** 어울리는 시간대. 있으면 방문 순서와 날짜 배분에 반영한다 */
  slot?: SlotType;
}

export interface ItineraryDay {
  day: number;
  placeIds: string[];
  /** 앞 장소 → 다음 장소 직선 거리(km). 길이는 placeIds.length - 1 */
  legKm: number[];
  /** 그날 시작점·끝점. 여행 정보가 있는 일정에만 있다(공항 또는 숙소) */
  start?: Place;
  end?: Place;
  /** 시작점(숙소·공항) → 첫 장소 직선 거리(km). 시작점이 있을 때만 */
  fromLodgingKm?: number;
  /** 마지막 장소 → 끝점(숙소·공항) 직선 거리(km). 끝점이 있을 때만 */
  toLodgingKm?: number;
  /** 하루 총 직선 거리 (시작·끝 구간 포함) */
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
  /** 손으로 옮긴 일정. 장소가 바뀌어도 순서를 유지한다 */
  manual?: boolean;
  /** 일정을 만들 때 쓴 숙소. 있으면 매일 숙소 왕복이고, 이동 시간 구간도 숙소 → … → 숙소 순서 */
  lodging?: Place;
  /** 이동 수단별 실제 이동 시간 (받아 온 것만) */
  travel?: Partial<Record<RoutedModeType, DayTravelType[]>>;
  /** 이동 수단별 도로 경로 선 (받아 온 것만) */
  routePaths?: Partial<Record<RoutedModeType, DayRoutePathType[]>>;
}

/** 항공편 시각은 시차 계산 없이 입력한 현지 시각 그대로 쓴다 */
export interface TripInfo {
  originCode: string;
  destinationCode: string;
  /** 현지 도착일 YYYY-MM-DD */
  startDate: string;
  /** 현지 출발일 YYYY-MM-DD */
  endDate: string;
  /** 가는 편 도착 시각 HH:mm */
  arrivalTime?: string;
  /** 오는 편 출발 시각 HH:mm */
  departureTime?: string;
  outboundFlight?: string;
  returnFlight?: string;
}

export interface Folder {
  id: string;
  name: string;
  country: string;
  places: Place[];
  /** 여행 구간·날짜 (이전에 만든 폴더에는 없을 수 있음) */
  trip?: TripInfo;
  /** AI 초안에 쓰는 여행 컨셉 */
  concept?: string;
  /** 사용자가 넣은 구간별 대중교통 시간(분). 키는 transitKey(장소, 장소) */
  transitMinutes?: Record<string, number>;
  /** 자동으로 불러온 구간의 노선. from은 조회할 때의 출발 장소 id */
  transitLines?: Record<string, { from: string; lines: string[] }>;
  /** AI가 함께 준 예비 후보 */
  spares?: Place[];
  /** 뺀 곳. 다시 추천하지 않는다 */
  excluded?: Place[];
  /** 숙소. 매일 출발·도착점 (이전 저장 데이터에는 없을 수 있음) */
  lodging?: Place | null;
  /** 마지막으로 만든 일정. 장소·숙소가 바뀌면 null로 무효화 */
  itinerary: Itinerary | null;
}
