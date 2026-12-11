import type { TripInfo } from '../types';
import { tripDayCount } from './trip';

const shortDate = (date: string) => date.slice(5).replace('-', '/');

/** "12/28 ~ 01/01 · 4박 5일" */
export function tripPeriod({ startDate, endDate }: TripInfo): string {
  const days = tripDayCount(startDate, endDate);
  return `${shortDate(startDate)} ~ ${shortDate(endDate)} · ${days - 1}박 ${days}일`;
}

/** "14:00 도착 · 17:30 출발". 넣은 시각이 없으면 null */
export function flightSummary({ arrivalTime, departureTime }: TripInfo): string | null {
  const parts = [arrivalTime && `${arrivalTime} 도착`, departureTime && `${departureTime} 출발`].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}
