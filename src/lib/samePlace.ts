import type { Place } from '../types';
import { haversineKm } from './geo';

/** 큰 공원처럼 지도 항목마다 중심이 조금씩 다른 곳까지 같은 곳으로 본다 */
const SAME_PLACE_KM = 0.5;

const namesOf = (place: Place) =>
  [place.name, place.localName].flatMap((name) => (name ? [name.replace(/\s/g, '').toLowerCase()] : []));

/** 지도 ID가 같거나, 이름(현지어 포함)이 같고 가까우면 같은 곳 */
export function isSamePlace(a: Place, b: Place): boolean {
  if (a.id === b.id) return true;
  const names = namesOf(b);
  return haversineKm(a, b) <= SAME_PLACE_KM && namesOf(a).some((name) => names.includes(name));
}
