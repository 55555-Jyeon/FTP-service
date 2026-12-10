import { useSyncExternalStore } from 'react';

export type RouteType = { name: 'home' } | { name: 'trip'; id: string };

export const HOME_HASH = '#/';
export const tripHash = (id: string) => `#/trip/${encodeURIComponent(id)}`;

export function parseRoute(hash: string): RouteType {
  const match = /^#\/trip\/([^/]+)$/.exec(hash);
  if (!match) return { name: 'home' };
  try {
    return { name: 'trip', id: decodeURIComponent(match[1]) };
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
