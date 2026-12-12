import { useEffect } from 'react';
import { useAccountStore } from '../store/useAccountStore';
import { useShareStore } from '../store/useShareStore';
import { parseRoute, TRIPS_HASH } from './route';

/** 없는 여행이면 목록으로 보낸다. 계정에서 함께 짜는 여행을 받는 중이면 기다린다 */
export function useLeaveMissingTrip(id: string, exists: boolean) {
  const status = useAccountStore((s) => s.status);
  const loaded = useShareStore((s) => s.loaded);
  const waiting = status === 'loading' || (status === 'signed-in' && !loaded);

  useEffect(
    function leaveMissingTrip() {
      // 공유를 시작해 id가 바뀐 경우처럼 이미 다른 주소로 옮겼으면 두고 본다
      const route = parseRoute(window.location.hash);
      if (!exists && !waiting && route.name === 'trip' && route.id === id) window.location.replace(TRIPS_HASH);
    },
    [id, exists, waiting],
  );
}
