import { useSyncExternalStore } from 'react';

export type TripViewType = 'plan' | 'info';

export type RouteType = { name: 'home' } | { name: 'trips' } | { name: 'join'; id: string } | { name: 'trip'; id: string; view: TripViewType };

export const HOME_HASH = '#/';
export const TRIPS_HASH = '#/trips';
export const tripHash = (id: string) => `#/trip/${encodeURIComponent(id)}`;
export const tripInfoHash = (id: string) => `${tripHash(id)}/info`;

export const joinHash = (id: string) => `#/join/${encodeURIComponent(id)}`;

export function parseRoute(hash: string): RouteType {
  if (hash === TRIPS_HASH) return { name: 'trips' };
  const invite = /^#\/join\/([A-Za-z0-9-]+)$/.exec(hash);
  if (invite) return { name: 'join', id: invite[1] };
  const match = /^#\/trip\/([^/]+)(\/info)?$/.exec(hash);
  if (!match) return { name: 'home' };
  try {
    return { name: 'trip', id: decodeURIComponent(match[1]), view: match[2] ? 'info' : 'plan' };
  } catch {
    return { name: 'home' };
  }
}

const subscribe = (onChange: () => void) => {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
};

/** 주소의 해시를 따라가는 현재 화면. 뒤로 가기가 그대로 동작한다 */
export function useRoute(): RouteType {
  return parseRoute(useSyncExternalStore(subscribe, () => window.location.hash));
}
