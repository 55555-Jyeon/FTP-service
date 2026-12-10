import type { Folder, TripInfo } from '../types';

export const MAX_TRIP_DAYS = 14;

/** 하루 활동 시간대와 공항 여유 시간 (시 단위) */
const DAY_START = 9;
const DAY_END = 21;
const AFTER_ARRIVAL = 1.5;
const BEFORE_DEPARTURE = 3;
const DAY_MS = 86_400_000;

const toUtc = (date: string) => Date.parse(`${date}T00:00:00Z`);

/** 가는 날과 오는 날을 모두 포함한 일수. 날짜가 없거나 순서가 뒤집히면 0 */
export function tripDayCount(startDate: string, endDate: string): number {
  const diff = (toUtc(endDate) - toUtc(startDate)) / DAY_MS;
  return Number.isFinite(diff) && diff >= 0 ? diff + 1 : 0;
}

const toHours = (time: string | undefined): number | undefined => {
  const [h, m] = (time ?? '').split(':').map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h + m / 60 : undefined;
};

/** 그날 돌아다닐 수 있는 시간대. 첫날은 도착 이후, 마지막 날은 출발 전까지만 */
export function dayWindow(trip: TripInfo, day: number, count: number): { start: number; end: number } {
  const arrival = toHours(trip.arrivalTime);
  const departure = toHours(trip.departureTime);
  return {
    start: day === 0 && arrival !== undefined ? Math.max(DAY_START, arrival + AFTER_ARRIVAL) : DAY_START,
    end: day === count - 1 && departure !== undefined ? Math.min(DAY_END, departure - BEFORE_DEPARTURE) : DAY_END,
  };
}

/** 날마다 장소를 돌 수 있는 시간 */
export function dayHours(trip: TripInfo): number[] {
  const count = tripDayCount(trip.startDate, trip.endDate);
  return Array.from({ length: count }, (_, i) => {
    const { start, end } = dayWindow(trip, i, count);
    return Math.max(0, end - start);
  });
}

/** 장소 수를 활동 시간에 비례해 날짜별로 나눈다(최대 나머지법). 모든 날이 0이면 고르게 */
export function allocateCapacities(hours: number[], count: number): number[] {
  const total = hours.reduce((sum, h) => sum + h, 0);
  const weights = total > 0 ? hours : hours.map(() => 1);
  const weightSum = total > 0 ? total : hours.length;

  const exact = weights.map((w) => (count * w) / weightSum);
  const result = exact.map(Math.floor);
  let rest = count - result.reduce((sum, n) => sum + n, 0);

  exact
    .map((value, i) => ({ i, fraction: value - result[i], weight: weights[i] }))
    .filter((d) => d.weight > 0)
    .sort((a, b) => b.fraction - a.fraction || b.weight - a.weight || a.i - b.i)
    .forEach(({ i }) => {
      if (rest <= 0) return;
      result[i] += 1;
      rest -= 1;
    });
  return result;
}

/** 현지 날짜 YYYY-MM-DD */
export function toDateString(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 계획 중(가는 날 빠른 순, 날짜 없는 폴더는 뒤)과 지난 여행(최근 순)으로 나눈다 */
export function splitTrips(folders: Folder[], today: string): { upcoming: Folder[]; past: Folder[] } {
  const isPast = (f: Folder) => Boolean(f.trip && f.trip.endDate < today);
  const startOf = (f: Folder) => f.trip?.startDate ?? '9999-99-99';
  return {
    upcoming: folders.filter((f) => !isPast(f)).sort((a, b) => startOf(a).localeCompare(startOf(b))),
    past: folders.filter(isPast).sort((a, b) => startOf(b).localeCompare(startOf(a))),
  };
}
